import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, useWallet } from "@/lib/auth";
import { startAblinerDeposit } from "@/lib/abliner.functions";
import { requestWithdrawalWithSms } from "@/lib/sms.functions";
import { COUNTRIES, normalizeCountryPhone, type CountryCode } from "@/lib/countries";
import { TransactionStatement } from "@/components/site/TransactionStatement";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errMsg, money } from "@/lib/format";

export type MyLimits = {
  country: CountryCode;
  currency: string;
  min_stake: number;
  max_stake: number;
  min_deposit: number;
  max_deposit: number;
  min_withdrawal: number;
  max_withdrawal: number;
  enabled: boolean;
};

export function useMyLimits() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["my-limits", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("my_limits");
      if (error) throw error;
      const row = (Array.isArray(data) ? data[0] : data) as MyLimits | undefined;
      return row ?? null;
    },
  });
}

export function AblinerWallet({ limits }: { limits: MyLimits }) {
  const { user } = useAuth();
  const wallet = useWallet();
  const qc = useQueryClient();
  const deposit = useServerFn(startAblinerDeposit);
  const requestWithdrawal = useServerFn(requestWithdrawalWithSms);
  const country = COUNTRIES.UG;
  const cur = "UGX";
  const myPhone = user?.email?.split("@")[0] ?? "";
  const local = myPhone.startsWith("256") ? "0" + myPhone.slice(3) : "";
  const [dep, setDep] = useState({ amount: String(limits.min_deposit), phone: local });
  const [wd, setWd] = useState({ amount: "", phone: local });
  useEffect(() => {
    if (local) {
      setDep((d) => (d.phone ? d : { ...d, phone: local }));
      setWd((w) => (w.phone ? w : { ...w, phone: local }));
    }
  }, [local]);
  const balance = Number(wallet.data?.balance ?? 0);

  const tx = useQuery({
    queryKey: ["my-tx", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("transactions")
        .select("*")
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      const { data: withdrawals, error: withdrawalError } = await supabase
        .from("withdrawals")
        .select("transaction_id,status")
        .eq("user_id", user!.id);
      if (withdrawalError) throw withdrawalError;
      return (data ?? []).map((row) => ({
        ...row,
        withdrawal_status: withdrawals?.find((x) => x.transaction_id === row.id)?.status,
      }));
    },
    refetchInterval: (q) => (q.state.data?.some((x) => x.status === "pending") ? 15000 : false),
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["wallet"] });
    qc.invalidateQueries({ queryKey: ["my-tx"] });
  };

  const depM = useMutation({
    mutationFn: () =>
      deposit({
        data: {
          amount: Number(dep.amount),
          phone: dep.phone.replace(/\s/g, ""),
          origin: window.location.origin,
        },
      }),
    onSuccess: (result) => {
      refresh();
      toast.success("Ombi la Abliner limetumwa. Thibitisha kwenye simu yako.");
      if (result.paymentUrl) window.location.href = result.paymentUrl;
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const wdM = useMutation({
    mutationFn: async () => {
      const phone = normalizeCountryPhone(wd.phone, "UG");
      if (!phone) throw new Error("Weka namba sahihi ya Uganda.");
      await requestWithdrawal({ data: { amount: Number(wd.amount), phone, provider: "ABLINER" } });
    },
    onSuccess: () => {
      toast.success("Ombi la kutoa pesa kupitia Abliner limetumwa.");
      setWd({ ...wd, amount: "" });
      refresh();
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const depAmt = Number(dep.amount);
  const wdAmt = Number(wd.amount);
  return (
    <div className="space-y-4 px-4 py-5 sm:px-8">
      <div className="bg-card py-2 text-foreground">
        <p className="text-xs uppercase text-muted-foreground">
          {country.flag} {country.name} · Salio
        </p>
        <p className="text-3xl font-extrabold text-primary">{money(balance, cur)}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Bonasi {money(Number(wallet.data?.bonus_balance ?? 0), cur)} · Dau{" "}
          {money(limits.min_stake, cur)} – {money(limits.max_stake, cur)}
        </p>
      </div>
      {!limits.enabled && (
        <p
          role="status"
          className="rounded-lg border border-destructive p-3 text-sm text-destructive"
        >
          Malipo ya Uganda kupitia Abliner yamesitishwa kwa sasa.
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3 rounded-xl border bg-card p-4">
          <h2 className="text-xl font-bold uppercase">Weka pesa · Abliner</h2>
          <p className="text-xs text-muted-foreground">
            Mobile money Uganda · Min {money(limits.min_deposit, cur)} · Max{" "}
            {money(limits.max_deposit, cur)}
          </p>
          <Label htmlFor="ug-deposit-phone">Namba ya simu</Label>
          <Input
            id="ug-deposit-phone"
            aria-label="Namba ya simu ya kuweka Uganda"
            placeholder={country.placeholder}
            inputMode="tel"
            className="h-12 text-lg"
            value={dep.phone}
            onChange={(e) => setDep({ ...dep, phone: e.target.value })}
          />
          <Label htmlFor="ug-deposit-amount">Kiasi (UGX)</Label>
          <Input
            id="ug-deposit-amount"
            aria-label="Kiasi cha kuweka (UGX)"
            inputMode="numeric"
            value={dep.amount}
            onChange={(e) => setDep({ ...dep, amount: e.target.value.replace(/\D/g, "") })}
          />
          <div className="flex flex-wrap gap-2">
            {[1, 2, 5, 10]
              .map((m) => limits.min_deposit * m)
              .filter((v) => v <= limits.max_deposit)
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
              !limits.enabled ||
              depM.isPending ||
              depAmt < limits.min_deposit ||
              depAmt > limits.max_deposit ||
              !normalizeCountryPhone(dep.phone, "UG")
            }
            onClick={() => depM.mutate()}
          >
            {depM.isPending ? "Inatuma…" : "Lipa sasa"}
          </Button>
        </div>
        <div className="space-y-3 rounded-xl border bg-card p-4">
          <h2 className="text-xl font-bold uppercase">Toa pesa · Abliner</h2>
          <p className="text-xs text-muted-foreground">
            Min {money(limits.min_withdrawal, cur)} · Max {money(limits.max_withdrawal, cur)}
          </p>
          <Label htmlFor="ug-withdraw-phone">Namba ya simu</Label>
          <Input
            id="ug-withdraw-phone"
            aria-label="Namba ya simu ya kutoa Uganda"
            placeholder={country.placeholder}
            inputMode="tel"
            className="h-12 text-lg"
            value={wd.phone}
            onChange={(e) => setWd({ ...wd, phone: e.target.value })}
          />
          <Label htmlFor="ug-withdraw-amount">Kiasi (UGX)</Label>
          <Input
            id="ug-withdraw-amount"
            aria-label="Kiasi cha kutoa (UGX)"
            inputMode="numeric"
            value={wd.amount}
            onChange={(e) => setWd({ ...wd, amount: e.target.value.replace(/\D/g, "") })}
          />
          <Button
            variant="outline"
            className="w-full"
            disabled={
              !limits.enabled ||
              wdM.isPending ||
              wdAmt < limits.min_withdrawal ||
              wdAmt > limits.max_withdrawal ||
              wdAmt > balance ||
              !normalizeCountryPhone(wd.phone, "UG")
            }
            onClick={() => wdM.mutate()}
          >
            Omba kutoa
          </Button>
        </div>
      </div>
      <TransactionStatement
        paymentTabs
        currency="UGX"
        rows={tx.data ?? []}
        loading={tx.isLoading}
        error={tx.error ? errMsg(tx.error) : undefined}
      />
    </div>
  );
}
