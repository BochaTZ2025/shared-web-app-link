import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, useSettings, useWallet } from "@/lib/auth";
import { usePrefs } from "@/lib/prefs";
import {
  startSonicDeposit,
  checkSonicDeposit,
  reconcileSonicDeposits,
} from "@/lib/sonicpesa.functions";
import { startAblinerDeposit } from "@/lib/abliner.functions";
import { requestWithdrawalWithSms } from "@/lib/sms.functions";
import { depositGateway, gatewayEnabled, requireGatewayEnabled } from "@/lib/payment-routing";
import { networkImages } from "@/lib/network-images";
import { RequireAuth } from "@/components/site/RequireAuth";
import { TransactionStatement } from "@/components/site/TransactionStatement";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errMsg, money } from "@/lib/format";
import { seo } from "@/lib/seo";
import { detectNetwork, formatLocalPhone } from "@/lib/network";
import { AblinerWallet, useMyLimits } from "@/components/site/AblinerWallet";
import { Smartphone } from "lucide-react";

export const Route = createFileRoute("/wallet")({
  ssr: false,
  validateSearch: (search: { tab?: unknown }): { tab?: "deposit" | "withdraw" | "history" } => ({
    tab: search.tab === "withdraw" ? "withdraw" : search.tab === "history" ? "history" : "deposit",
  }),
  head: () => seo("Wallet", "Weka na toa pesa kwa simu, na uone miamala yako."),
  component: () => <WalletShell />,
});

function WalletShell() {
  return (
    <div>
      <RequireAuth>
        <WalletRouter />
      </RequireAuth>
    </div>
  );
}

function WalletRouter() {
  const limits = useMyLimits();
  if (limits.isLoading) return <p className="p-4 text-sm text-muted-foreground">Inapakia…</p>;
  if (limits.data?.country === "UG") return <AblinerWallet limits={limits.data} />;
  if (limits.data && limits.data.country !== "TZ")
    return (
      <p
        role="status"
        className="m-4 rounded-lg border border-destructive p-4 text-sm text-destructive"
      >
        Malipo yanapatikana kwa akaunti za Tanzania na Uganda tu. Historia yako ya zamani
        imehifadhiwa.
      </p>
    );
  return <WalletPage />;
}

function WalletPage() {
  const { user } = useAuth();
  const { t } = usePrefs();
  const wallet = useWallet();
  const s = useSettings().data;
  const cur = s?.currency;
  const qc = useQueryClient();
  const sonicDeposit = useServerFn(startSonicDeposit);
  const requestWithdrawal = useServerFn(requestWithdrawalWithSms);
  const ablinerDeposit = useServerFn(startAblinerDeposit);
  const checkSonic = useServerFn(checkSonicDeposit);
  const reconcile = useServerFn(reconcileSonicDeposits);
  const ps = (s?.payment_settings ?? {}) as {
    min_deposit?: number;
    max_deposit?: number;
    min_withdrawal?: number;
  };
  const minD = Number(ps.min_deposit ?? 65000);
  const maxD = Number(ps.max_deposit ?? 5000000);
  const [dep, setDep] = useState({ amount: "", phone: "" });
  useEffect(() => {
    if (s && !dep.amount) setDep((d) => ({ ...d, amount: String(minD) }));
  }, [s, minD]); // eslint-disable-line react-hooks/exhaustive-deps
  const { tab = "deposit" } = Route.useSearch();
  const paymentTab = tab;
  const navigate = useNavigate();
  const [wd, setWd] = useState({ amount: "", phone: "", provider: "M-Pesa" });
  const myPhone = user?.email?.split("@")[0] ?? "";
  useEffect(() => {
    const local = formatLocalPhone(myPhone);
    if (!local) return;
    setDep((d) => (d.phone ? d : { ...d, phone: local }));
    setWd((w) =>
      w.phone ? w : { ...w, phone: local, provider: detectNetwork(local)?.provider ?? w.provider },
    );
  }, [myPhone]);
  const depNet = detectNetwork(dep.phone);
  const depGateway = depNet ? (depNet.id === "voda" ? "SONICPESA" : "ABLINER") : null;
  const depositAvailable = !!s && !!depGateway && gatewayEnabled(s.payment_settings, depGateway);
  const wdNet = detectNetwork(wd.phone);
  const wdGateway = wdNet ? (wdNet.id === "voda" ? "SONICPESA" : "ABLINER") : null;
  const withdrawalAvailable = !!s && !!wdGateway && gatewayEnabled(s.payment_settings, wdGateway);
  const balance = Number(wallet.data?.balance ?? 0);
  const minW = Number(
    ((s?.payment_settings ?? {}) as { min_withdrawal?: number }).min_withdrawal ?? 2000,
  );

  const tx = useQuery({
    queryKey: ["my-tx", user?.id],
    queryFn: async () => {
      if (!user) return [];
      const result = await reconcile({ data: { admin: false } });
      if (result.confirmed) {
        void qc.invalidateQueries({ queryKey: ["wallet"] });
        void qc.invalidateQueries({ queryKey: ["agent-details"] });
        void qc.invalidateQueries({ queryKey: ["agent-earnings"] });
      }
      const { data, error } = await supabase
        .from("transactions")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      const { data: withdrawals, error: withdrawalError } = await supabase
        .from("withdrawals")
        .select("transaction_id,status")
        .eq("user_id", user.id);
      if (withdrawalError) throw withdrawalError;
      return (data ?? []).map((row) => ({
        ...row,
        withdrawal_status: withdrawals?.find((w) => w.transaction_id === row.id)?.status,
      }));
    },
    enabled: !!user,
    refetchInterval: (q) =>
      q.state.data?.some(
        (x) => x.status === "pending" && ["deposit", "withdrawal"].includes(x.type),
      )
        ? 15000
        : false,
  });
  const pendingCount =
    tx.data?.filter((x) => x.status === "pending" && x.type === "deposit").length ?? 0;
  useEffect(() => {
    qc.invalidateQueries({ queryKey: ["wallet"] });
  }, [pendingCount, qc]);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["wallet"] });
    qc.invalidateQueries({ queryKey: ["my-tx"] });
  };

  const depM = useMutation({
    mutationFn: async () => {
      const data = { amount: Number(dep.amount), phone: dep.phone.replace(/\s/g, "") };
      const gateway = depositGateway(data.phone);
      requireGatewayEnabled(s?.payment_settings, gateway);
      if (gateway === "ABLINER")
        return ablinerDeposit({ data: { ...data, origin: window.location.origin } });
      const result = await sonicDeposit({ data });
      return { ...result, paymentUrl: null };
    },
    onSuccess: (r) => {
      refresh();
      toast.success(t("depositStarted"));
      if (r.paymentUrl) window.location.href = r.paymentUrl;
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const withdraw = useMutation({
    mutationFn: async () => {
      if (!wdNet) throw new Error("Mtandao wa simu haujatambuliwa.");
      const provider = wdNet.id === "voda" ? "M-Pesa" : "ABLINER";
      return requestWithdrawal({
        data: { amount: Number(wd.amount), phone: wd.phone.replace(/\s/g, ""), provider },
      });
    },
    onSuccess: () => {
      toast.success(t("withdrawSent"));
      setWd({ ...wd, amount: "" });
      refresh();
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <div className="space-y-4 px-4 py-5 sm:px-8">
      <div className="grid grid-cols-3 border-b">
        <Button
          variant="ghost"
          className="sports-tab rounded-none"
          aria-pressed={paymentTab === "deposit"}
          onClick={() => navigate({ to: "/wallet", search: { tab: "deposit" } })}
        >
          {t("deposit")}
        </Button>
        <Button
          variant="ghost"
          className="sports-tab rounded-none"
          aria-pressed={paymentTab === "withdraw"}
          onClick={() => navigate({ to: "/wallet", search: { tab: "withdraw" } })}
        >
          {t("withdraw")}
        </Button>
        <Button
          variant="ghost"
          className="sports-tab rounded-none"
          aria-pressed={paymentTab === "history"}
          onClick={() => navigate({ to: "/wallet", search: { tab: "history" } })}
        >
          {t("transactions")}
        </Button>
      </div>
      <div className="bg-card py-2 text-right text-foreground">
        <p className="text-xs uppercase text-muted-foreground">Salio linaloweza kutolewa</p>
        <p className="text-3xl font-extrabold text-primary">
          {money(Math.min(balance, 15000000), cur)}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Salio lote {money(balance, cur)} · Bonasi{" "}
          {money(Number(wallet.data?.bonus_balance ?? 0), cur)} (haitolewi) · Kikomo TZS
          15,000,000/siku
        </p>
      </div>
      {paymentTab === "history" &&
        (() => {
          const rows = tx.data ?? [];
          const sum = (type: string) =>
            rows
              .filter((r) => r.type === type && r.status === "pending")
              .reduce((a, r) => a + Math.abs(Number(r.amount)), 0);
          const last = (type: string) => rows.find((r) => r.type === type);
          const label = (r?: {
            type: string;
            status: string;
            withdrawal_status?: string | undefined;
            note?: string | null;
          }) =>
            !r
              ? "Hakuna"
              : r.status === "successful"
                ? r.type === "withdrawal" && /^Withdraw successful\b/i.test(r.note ?? "")
                  ? "Withdraw successful"
                  : r.type === "withdrawal" && /^DEMO\b/i.test(r.note ?? "")
                    ? "Ametoa hela (DEMO)"
                    : "Imekamilika"
                : r.status === "failed"
                  ? "Imeshindikana"
                  : r.status === "reversed" || r.withdrawal_status === "rejected"
                    ? "Imerudishwa"
                    : r.withdrawal_status === "approved" || r.withdrawal_status === "processing"
                      ? "Imeidhinishwa · inasubiri malipo"
                      : "Inasubiri";
          const cards = [
            {
              title: "Deposit ya mwisho",
              status: label(last("deposit")),
              amount: last("deposit")?.amount,
              pending: sum("deposit"),
            },
            {
              title: "Withdraw ya mwisho",
              status: label(last("withdrawal")),
              amount: last("withdrawal")?.amount,
              pending: sum("withdrawal"),
            },
          ];
          return (
            <div className="grid grid-cols-2 gap-3">
              {cards.map((c) => (
                <div key={c.title} className="min-w-0 rounded-xl border bg-card p-3">
                  <p className="truncate text-xs text-muted-foreground">{c.title}</p>
                  <p className="truncate font-bold">
                    {c.amount === undefined ? "—" : money(Math.abs(Number(c.amount)), cur)}
                  </p>
                  <p className="truncate text-xs font-semibold text-primary">{c.status}</p>
                  <p className="mt-1 truncate text-[11px] text-muted-foreground">
                    Zinasubiri: {money(c.pending, cur)}
                  </p>
                </div>
              ))}
            </div>
          );
        })()}
      <div>
        <div className={`payment-form space-y-4 py-4 ${paymentTab === "deposit" ? "" : "hidden"}`}>
          <div className="flex items-center gap-3 bg-muted px-4 py-2">
            <Smartphone className="size-6 shrink-0 text-muted-foreground" />
            <Input
              aria-label={t("phone")}
              placeholder="0712 345 678"
              inputMode="tel"
              className="border-0 bg-transparent"
              value={dep.phone}
              onChange={(e) => setDep({ ...dep, phone: formatLocalPhone(e.target.value) })}
            />
          </div>
          {depNet && (
            <div className="flex h-16 items-center gap-4 bg-muted px-4">
              <img
                src={networkImages[depNet.id].url}
                alt={depNet.name}
                className="h-7 w-10 object-contain"
              />
              <span className="font-semibold text-muted-foreground">{depNet.name}</span>
            </div>
          )}
          {depNet && s && !depositAvailable && (
            <p role="status" className="text-sm text-destructive">
              Malipo ya {depNet.name} yamesitishwa kwa sasa.
            </p>
          )}
          <Label>{t("amount")} (TZS)</Label>
          <Input
            aria-label={`${t("amount")} (TZS)`}
            placeholder={`Min. ${minD.toLocaleString()}`}
            inputMode="numeric"
            value={dep.amount}
            onChange={(e) => setDep({ ...dep, amount: e.target.value.replace(/\D/g, "") })}
          />
          <div className="flex flex-wrap gap-2">
            {[minD, minD * 2, minD * 5, minD * 10]
              .filter((v) => v <= maxD)
              .map((v) => (
                <Button
                  key={v}
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setDep({ ...dep, amount: String(v) })}
                >
                  {v.toLocaleString()}
                </Button>
              ))}
          </div>
          <Button
            className="w-full"
            disabled={
              depM.isPending ||
              Number(dep.amount) < minD ||
              Number(dep.amount) > maxD ||
              !depositAvailable
            }
            onClick={() => depM.mutate()}
          >
            {depM.isPending ? t("processing") : t("payNow")}
          </Button>
          <p className="pt-2 text-sm leading-6 text-muted-foreground">
            {t("depositNote")}
            <br />
            Min {money(minD, cur)} · Max {money(maxD, cur)}
          </p>
        </div>
        <div className={`payment-form space-y-4 py-4 ${paymentTab === "withdraw" ? "" : "hidden"}`}>
          <div className="flex items-center gap-3 bg-muted px-4 py-2">
            <Smartphone className="size-6 shrink-0 text-muted-foreground" />
            <Input
              aria-label={t("phone")}
              placeholder="0712 345 678"
              inputMode="tel"
              className="border-0 bg-transparent"
              value={wd.phone}
              onChange={(e) => {
                const phone = formatLocalPhone(e.target.value);
                setWd({ ...wd, phone, provider: detectNetwork(phone)?.provider ?? wd.provider });
              }}
            />
          </div>
          {wdNet && (
            <div className="flex h-16 items-center gap-4 bg-muted px-4">
              <img
                src={networkImages[wdNet.id].url}
                alt={wdNet.name}
                className="h-7 w-10 object-contain"
              />
              <span className="font-semibold text-muted-foreground">{wdNet.name}</span>
            </div>
          )}
          {wdNet && s && !withdrawalAvailable && (
            <p role="status" className="text-sm text-destructive">
              Kutoa pesa kupitia {wdNet.name} kumesitishwa kwa sasa.
            </p>
          )}
          <Label>{t("amount")}</Label>
          <Input
            aria-label={t("amount")}
            placeholder={`Min. ${minW.toLocaleString()}`}
            inputMode="numeric"
            value={wd.amount}
            onChange={(e) => setWd({ ...wd, amount: e.target.value.replace(/\D/g, "") })}
          />
          <Button
            variant="outline"
            className="w-full"
            disabled={
              !withdrawalAvailable ||
              withdraw.isPending ||
              Number(wd.amount) < minW ||
              Number(wd.amount) > balance ||
              Number(wd.amount) > 15000000
            }
            onClick={() => withdraw.mutate()}
          >
            {t("requestWithdraw")}
          </Button>
          <p className="pt-2 text-sm leading-6 text-muted-foreground">
            {t("withdrawNote")}
            <br />
            Min {money(minW, cur)}
          </p>
        </div>
      </div>
      {paymentTab === "history" && (
        <TransactionStatement
          paymentTabs
          rows={tx.data ?? []}
          loading={tx.isLoading}
          error={tx.error ? errMsg(tx.error) : undefined}
          action={(row) =>
            row.provider === "SONICPESA" && row.type === "deposit" && row.status === "pending" ? (
              <Button
                variant="outline"
                size="sm"
                className="mt-2"
                onClick={async () => {
                  try {
                    const result = await checkSonic({ data: { id: row.id } });
                    refresh();
                    toast.info(
                      result.status === "successful"
                        ? "Malipo yamethibitishwa."
                        : "Malipo bado yanasubiri.",
                    );
                  } catch (error) {
                    toast.error(errMsg(error));
                  }
                }}
              >
                Kagua malipo
              </Button>
            ) : null
          }
        />
      )}
    </div>
  );
}
