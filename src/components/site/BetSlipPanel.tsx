import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { X, Share2, ChevronDown, Info, Save, FolderOpen } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useBetSlip, type Selection } from "@/lib/betslip";
import { useAuth, useSettings, useWallet } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { errMsg } from "@/lib/format";
import { calcPayout } from "@/lib/payout";
import { payoutConfigFrom, tsh } from "@/lib/settings-payout";
import { BookingShare } from "@/components/site/BookingShare";

export function BetSlipPanel({
  onClose,
  initialCode,
}: {
  onClose?: () => void;
  initialCode?: string;
}) {
  const slip = useBetSlip();
  const { user } = useAuth();
  const settings = useSettings();
  const wallet = useWallet();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [taxOpen, setTaxOpen] = useState(false);
  const [codeInput, setCodeInput] = useState("");
  const [lastCode, setLastCode] = useState<string | null>(null);
  const [codePending, setCodePending] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const restoredCode = useRef<string | null>(null);
  const selectionKey = slip.selections.map((s) => s.oddId).join(",");
  useEffect(() => {
    setLastCode(null);
    setShareOpen(false);
  }, [selectionKey]);
  const requestId = useRef<string>(crypto.randomUUID());
  const cfg = payoutConfigFrom(settings.data);
  const stakeN = Number(slip.stake) || 0;
  const prices = slip.selections.map((s) => s.price);
  const p = useMemo(
    () => calcPayout(stakeN, prices, cfg),
    [stakeN, prices.join(","), JSON.stringify(cfg)],
  );
  const minStake = Number(settings.data?.min_stake ?? 0);
  const maxStake = Number(settings.data?.max_stake ?? Infinity);
  const stakeError =
    stakeN <= 0
      ? "Weka kiasi cha dau"
      : stakeN < minStake
        ? `Min stake is TSH ${tsh(minStake)}`
        : stakeN > maxStake
          ? `Max stake is TSH ${tsh(maxStake)}`
          : null;
  const balance = Number(wallet.data?.balance ?? 0);

  const place = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("place_bet_v2", {
        _odd_ids: slip.selections.map((s) => s.oddId),
        _stake: stakeN,
        _expected_prices: prices,
        _accept_changes: slip.acceptOdds,
        _request_id: requestId.current,
      });
      if (error) throw error;
      return data as string;
    },
    onSuccess: () => {
      toast.success("Bet placed! Good luck 🍀");
      requestId.current = crypto.randomUUID();
      slip.clear();
      qc.invalidateQueries({ queryKey: ["wallet"] });
      qc.invalidateQueries({ queryKey: ["my-bets"] });
      navigate({ to: "/my-bets" });
    },
    onError: async (e) => {
      const msg = errMsg(e);
      if (msg.includes("ODDS_CHANGED")) {
        const { data } = await supabase
          .from("odds")
          .select("id, price")
          .in(
            "id",
            slip.selections.map((s) => s.oddId),
          );
        if (data) slip.updatePrices(Object.fromEntries(data.map((o) => [o.id, Number(o.price)])));
        toast.warning("Odds zimebadilika. Kagua betslip yako kisha weka dau tena.");
      } else toast.error(msg);
    },
  });

  const makeCode = async (save: boolean) => {
    setCodePending(true);
    try {
      const { data, error } = await supabase.rpc("create_booking_code", {
        _odd_ids: slip.selections.map((s) => s.oddId),
        _save: save,
      });
      if (error) throw error;
      setLastCode(data);
      if (save) {
        qc.invalidateQueries({ queryKey: ["saved-slips"] });
        toast.success(`Betslip imehifadhiwa: ${data}`);
      } else setShareOpen(true);
    } catch (error) {
      toast.error(errMsg(error));
    } finally {
      setCodePending(false);
    }
  };

  const loadCode = async (code: string) => {
    const { data, error } = await supabase.rpc("get_booking", { _code: code });
    if (error) {
      toast.error(errMsg(error));
      return;
    }
    if (!data?.length) {
      toast.error("Code haipo au mechi zake zimeshaanza/kuisha");
      return;
    }
    slip.replaceAll(
      data.map((r): Selection => ({
        oddId: r.odd_id,
        matchId: r.match_id,
        matchLabel: r.match_label,
        marketName: r.market_name,
        label: r.label,
        price: Number(r.price),
      })),
    );
    toast.success(`Betslip ${code.toUpperCase()} imerejeshwa`);
    setCodeInput("");
  };

  const n = slip.selections.length;
  useEffect(() => {
    if (!initialCode || restoredCode.current === initialCode) return;
    restoredCode.current = initialCode;
    void loadCode(initialCode);
  }, [initialCode]);

  return (
    <div className="overflow-hidden bg-card">
      <div className="flex items-center justify-between border-b bg-card px-3 py-3 text-foreground">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          Mkeka{" "}
          <span className="grid size-6 place-items-center rounded-full bg-primary text-primary-foreground text-xs">
            {n}
          </span>
        </h2>
        {onClose && (
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close betslip">
            <X className="size-5" />
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 border-b text-center text-xs font-bold">
        <span className="border-b-2 border-primary bg-muted py-3">
          {n > 1 ? "Multiple" : "Single"}
        </span>
        <Button variant="ghost" asChild className="rounded-none text-xs">
          <Link to="/my-bets">Open Bets</Link>
        </Button>
      </div>
      {n === 0 ? (
        <div className="space-y-4 p-4">
          <div className="flex flex-col items-center gap-3 py-8 text-muted-foreground">
            <FolderOpen className="size-9" />
            <p className="text-sm">Mkeka hauna machaguo</p>
          </div>
          <RestoreBox value={codeInput} onChange={setCodeInput} onLoad={loadCode} />
          {user && <SavedSlips onLoad={loadCode} />}
        </div>
      ) : (
        <>
          <div className="space-y-3 p-3">
            {p.nextRule && (
              <div className="flex gap-2 rounded-xl bg-accent p-3 text-sm text-accent-foreground">
                <Info className="mt-0.5 size-4 shrink-0" />
                <p>
                  Ongeza mechi {p.nextRule.legs - p.qualifyingLegs} zaidi upate Win Bonus ya{" "}
                  {p.nextRule.pct}%. Odds za chini ni {cfg.bonus_min_odds.toFixed(2)}.
                </p>
              </div>
            )}
            <div className="flex items-center justify-between text-sm font-semibold">
              <Button
                variant="ghost"
                size="sm"
                disabled={codePending}
                onClick={() => (lastCode ? setShareOpen(true) : makeCode(false))}
              >
                <Share2 className="size-4" />
                {codePending ? "Inaandaa…" : "Share mkeka"}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={slip.clear}
                aria-label="Clear Betslip"
                title="Clear Betslip"
              >
                <X className="size-4" />
              </Button>
            </div>
            <ul className="divide-y divide-border">
              {slip.selections.map((s) => (
                <li key={s.oddId} className="ticket-selection flex overflow-hidden bg-card">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => slip.remove(s.oddId)}
                    aria-label="Remove selection"
                    className="mt-2 shrink-0 text-muted-foreground"
                  >
                    <X className="size-4" />
                  </Button>
                  <div className="min-w-0 flex-1 p-2.5">
                    <p className="truncate text-sm">⚽ {s.matchLabel.replace(" vs ", " - ")}</p>
                    <div className="mt-1 flex items-center justify-between gap-2 text-sm font-bold">
                      <span className="truncate">
                        {s.marketName} | Full Time - {s.label}
                      </span>
                      <span>{s.price.toFixed(2)}</span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-3 border-t bg-background p-3">
            <label className="flex items-center gap-3 text-sm">
              <Switch checked={slip.acceptOdds} onCheckedChange={slip.setAcceptOdds} /> Accept odds
              change
            </label>
            <div>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground">
                  TSH
                </span>
                <Input
                  aria-label="Stake in TSH"
                  inputMode="decimal"
                  className="h-12 pl-12 text-lg"
                  value={slip.stake}
                  onChange={(e) =>
                    slip.setStake(e.target.value.replace(/[^\d.]/g, "").slice(0, 12))
                  }
                />
              </div>
              <p
                className={`mt-1 text-xs ${stakeError && stakeN > 0 ? "text-destructive" : "text-muted-foreground"}`}
              >
                {stakeError ?? `Min Stake is TSH ${tsh(minStake)}`}
              </p>
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                {[1000, 5000, 10000, 50000].map((v) => (
                  <Button
                    key={v}
                    variant="secondary"
                    size="sm"
                    onClick={() => slip.setStake(String(v))}
                    className="px-1 text-xs"
                  >
                    {v.toLocaleString()}
                  </Button>
                ))}
              </div>
            </div>

            <dl className="space-y-1.5 text-sm">
              <Row label="Odds:" value={p.totalOdds.toFixed(2)} bold />
              <Row label="Stake:" value={`TSH ${tsh(stakeN)}`} />
              <Row label="Potential Winnings:" value={`TSH ${tsh(p.net)}`} />
              <Row label={`Win Bonus (${p.bonusPct}%):`} value={`TSH ${tsh(p.bonus)}`} />
              <div className="rounded-lg bg-muted px-3 py-2">
                <Button
                  variant="ghost"
                  onClick={() => setTaxOpen(!taxOpen)}
                  className="flex h-auto w-full items-center justify-between whitespace-normal p-0 text-xs"
                >
                  <span className="flex items-center gap-1">
                    <ChevronDown className={`size-4 transition ${taxOpen ? "rotate-180" : ""}`} />
                    Withholding Tax {p.taxRate}%:
                  </span>
                  <span>TSH {tsh(p.tax)}</span>
                </Button>
                {taxOpen && (
                  <p className="mt-1 pl-5 text-xs text-muted-foreground">
                    Kodi ni {p.taxRate}% ya TSH {tsh(p.taxable)} (faida
                    {cfg.tax_include_bonus ? " + bonus" : ""}).
                  </p>
                )}
              </div>
              <Row label="Payout:" value={`TSH ${tsh(p.payout)}`} bold big />
            </dl>

            {user ? (
              <>
                <Button
                  className="h-12 w-full text-base font-bold uppercase"
                  disabled={place.isPending || !!stakeError || stakeN > balance}
                  onClick={() => place.mutate()}
                >
                  {place.isPending
                    ? "Inaweka…"
                    : stakeN > balance
                      ? "Salio halitoshi"
                      : `Place bet TSH ${tsh(stakeN)}`}
                </Button>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Salio: TSH {tsh(balance)}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={codePending}
                    onClick={() => makeCode(true)}
                    className="px-0 text-xs"
                  >
                    <Save className="size-3.5" />
                    Save betslip
                  </Button>
                </div>
              </>
            ) : (
              <>
                <Button className="h-12 w-full text-base font-bold uppercase" asChild>
                  <Link to="/auth" search={{ mode: "login" }}>
                    Log in to place bet
                  </Link>
                </Button>
                <p className="text-center text-sm">
                  Huna akaunti?{" "}
                  <Link to="/auth" search={{ mode: "register" }} className="font-bold underline">
                    Join Now
                  </Link>
                </p>
              </>
            )}
          </div>
        </>
      )}
      {lastCode && (
        <BookingShare
          code={lastCode}
          selections={slip.selections}
          stake={stakeN}
          payout={p}
          open={shareOpen}
          onOpenChange={setShareOpen}
          onLoad={() => {
            setShareOpen(false);
            void loadCode(lastCode);
          }}
        />
      )}
    </div>
  );
}

function Row({
  label,
  value,
  bold,
  big,
}: {
  label: string;
  value: string;
  bold?: boolean;
  big?: boolean;
}) {
  return (
    <div
      className={`flex justify-between gap-2 ${bold ? "font-bold" : ""} ${big ? "text-base text-primary" : ""}`}
    >
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function RestoreBox({
  value,
  onChange,
  onLoad,
}: {
  value: string;
  onChange: (v: string) => void;
  onLoad: (c: string) => void;
}) {
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim().length >= 4) onLoad(value.trim());
      }}
    >
      <Input
        placeholder="Weka booking code"
        value={value}
        onChange={(e) => onChange(e.target.value.toUpperCase().slice(0, 12))}
        className="bg-card"
      />
      <Button type="submit" variant="outline">
        Load
      </Button>
    </form>
  );
}

function SavedSlips({ onLoad }: { onLoad: (c: string) => void }) {
  const { user } = useAuth();
  const q = useQuery({
    queryKey: ["saved-slips", user?.id],
    queryFn: async () =>
      (
        await supabase
          .from("booking_codes")
          .select("code, odd_ids, created_at")
          .eq("saved", true)
          .order("created_at", { ascending: false })
          .limit(10)
      ).data ?? [],
  });
  if (!q.data?.length) return null;
  return (
    <div className="rounded-xl bg-card p-3">
      <p className="mb-2 flex items-center gap-1.5 text-sm font-bold">
        <FolderOpen className="size-4" />
        Betslip zilizohifadhiwa
      </p>
      <ul className="divide-y text-sm">
        {q.data.map((s) => (
          <li key={s.code} className="flex items-center justify-between py-2">
            <span>
              <b className="tracking-widest">{s.code}</b> · {s.odd_ids.length} mechi
            </span>
            <Button size="sm" variant="outline" onClick={() => onLoad(s.code)}>
              Restore
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
