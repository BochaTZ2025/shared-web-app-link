import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, useWallet, useSettings } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { AviatorStakePanel } from "@/components/site/AviatorStakePanel";
import { AviatorDemoActivity } from "@/components/site/AviatorDemoActivity";
import { errMsg, money } from "@/lib/format";
import { seo } from "@/lib/seo";
import {
  cashoutResult,
  canStartAviatorStake,
  type AviatorPhase,
  type AviatorStatus,
} from "@/lib/aviator";
import plane from "@/assets/aviator-plane-realistic.png";
import { ArrowLeft, Maximize, Minimize, Wallet, History, RefreshCw } from "lucide-react";

export const Route = createFileRoute("/aviator")({
  ssr: false,
  head: () => seo("Aviator", "Aviator ya WinPari: salio lako, dau na historia yako ya michezo."),
  component: Aviator,
});

function Aviator() {
  const { user, loading } = useAuth();
  const wallet = useWallet();
  const settings = useSettings();
  const qc = useQueryClient();
  const [stakes, setStakes] = useState<[string, string]>(["1000", "1000"]);
  const [activePanel, setActivePanel] = useState<number | null>(null);
  const [roundStake, setRoundStake] = useState(0);
  const [phase, setPhase] = useState<AviatorPhase>("idle");
  const [mult, setMult] = useState(1);
  const [result, setResult] = useState<{ payout: number; at: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [recovering, setRecovering] = useState(true);
  const [connectionError, setConnectionError] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const roundRef = useRef<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const busyRef = useRef(false);
  const gameRef = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  const min = Number(settings.data?.min_stake ?? 100);
  const max = Number(settings.data?.max_stake ?? 1000000);
  const balance = Number(wallet.data?.balance ?? 0);
  const history = useQuery({
    queryKey: ["aviator-history", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("aviator_history");
      if (error) throw error;
      return data ?? [];
    },
  });
  const stop = () => {
    if (pollRef.current) clearTimeout(pollRef.current);
    pollRef.current = null;
  };
  const finish = (status: AviatorStatus) => {
    stop();
    roundRef.current = null;
    setConnectionError(false);
    if (status.status === "cashed") {
      const r = cashoutResult(status);
      setResult(r);
      setMult(r.at);
      setPhase("cashed");
    } else {
      setResult(null);
      setMult(Number(status.crash_point ?? 1));
      setPhase("crashed");
    }
    qc.invalidateQueries({ queryKey: ["wallet"] });
    qc.invalidateQueries({ queryKey: ["aviator-history"] });
  };
  async function poll(id: string) {
    const { data, error } = await supabase.rpc("aviator_status", { _round_id: id });
    if (!alive.current || roundRef.current !== id) return;
    if (error) {
      setConnectionError(true);
    } else {
      const status = data as AviatorStatus;
      setConnectionError(false);
      if (status.status !== "flying") {
        finish(status);
        return;
      }
      setMult(Number(status.multiplier ?? 1));
    }
    pollRef.current = setTimeout(
      () => {
        void poll(id);
      },
      error ? 1500 : 400,
    );
  }
  useEffect(() => {
    alive.current = true;
    const update = () => setFullscreen(document.fullscreenElement === gameRef.current);
    document.addEventListener("fullscreenchange", update);
    return () => {
      alive.current = false;
      stop();
      roundRef.current = null;
      document.removeEventListener("fullscreenchange", update);
    };
  }, []);
  useEffect(() => {
    stop();
    roundRef.current = null;
    setPhase("idle");
    setMult(1);
    setResult(null);
    setActivePanel(null);
    setRoundStake(0);
    setRecovering(true);
  }, [user?.id]);
  useEffect(() => {
    if (loading || (user && (history.isPending || history.isError))) return;
    if (!recovering) return;
    const active = history.data?.find((h) => h.status === "flying");
    if (active) {
      let panel = 0;
      try {
        panel = sessionStorage.getItem(`aviator-panel:${active.id}`) === "1" ? 1 : 0;
      } catch {
        /* Storage may be unavailable. */
      }
      setStakes((previous) =>
        panel === 1 ? [previous[0], String(active.stake)] : [String(active.stake), previous[1]],
      );
      setActivePanel(panel);
      setRoundStake(Number(active.stake));
      setPhase("flying");
      roundRef.current = active.id;
      void poll(active.id);
    }
    setRecovering(false);
  }, [loading, user?.id, history.data, history.isPending, history.isError, recovering]);

  async function start(panel: number) {
    const amount = Number(stakes[panel]);
    if (
      !ready ||
      !canStartAviatorStake(amount, min, max, balance, !!roundRef.current, busyRef.current)
    )
      return;
    busyRef.current = true;
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc("aviator_start", { _stake: amount });
      if (error) throw error;
      if (!alive.current) return;
      const d = data as { id: string };
      try {
        sessionStorage.setItem(`aviator-panel:${d.id}`, String(panel));
      } catch {
        /* Round recovery defaults to panel one. */
      }
      setActivePanel(panel);
      setRoundStake(amount);
      roundRef.current = d.id;
      setResult(null);
      setMult(1);
      setPhase("flying");
      await qc.invalidateQueries({ queryKey: ["wallet"] });
      if (!alive.current || roundRef.current !== d.id) return;
      void poll(d.id);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  async function cashout() {
    const id = roundRef.current;
    if (!id || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc("aviator_cashout", { _round_id: id });
      if (error) throw error;
      if (!alive.current || roundRef.current !== id) return;
      const status = data as AviatorStatus;
      finish(status);
      await qc.invalidateQueries({ queryKey: ["wallet"] });
      if (status.status === "cashed") toast.success(`Umetoa ${money(status.payout)}`);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (gameRef.current?.requestFullscreen) await gameRef.current.requestFullscreen();
      else toast.error("Simu hii haiungi mkono skrini kamili.");
    } catch {
      toast.error("Skrini kamili haipatikani kwa sasa.");
    }
  }
  const locked = phase === "flying" || busy || recovering || !user;
  const x = Math.min(78, (Math.log(mult) / Math.log(10)) * 78);
  const y = Math.min(65, (Math.log(mult) / Math.log(10)) * 65);
  const past = history.data?.filter((h) => h.status !== "flying") ?? [];
  const ready =
    !!user &&
    !recovering &&
    !wallet.isPending &&
    !wallet.isError &&
    !settings.isPending &&
    !settings.isError;

  return (
    <div
      ref={gameRef}
      className="aviator-game mx-auto max-w-5xl overflow-hidden rounded-md bg-aviator text-aviator-foreground"
    >
      <div className="flex items-center justify-between border-b border-aviator-grid px-3 py-2">
        <Button
          asChild
          size="sm"
          variant="ghost"
          className="text-aviator-muted hover:bg-aviator-control hover:text-aviator-foreground"
        >
          <Link to="/casino">
            <ArrowLeft className="size-4" />
            Rudi nyuma
          </Link>
        </Button>
        <Button
          size="icon"
          variant="ghost"
          title={fullscreen ? "Ondoka skrini kamili" : "Skrini kamili"}
          aria-label={fullscreen ? "Ondoka skrini kamili" : "Skrini kamili"}
          onClick={toggleFullscreen}
          className="text-aviator-muted hover:bg-aviator-control"
        >
          {fullscreen ? <Minimize /> : <Maximize />}
        </Button>
      </div>
      <div className="flex items-center justify-between gap-3 bg-aviator-panel px-4 py-3">
        <h1 className="font-display text-3xl font-extrabold italic text-aviator-red">Aviator</h1>
        <Link
          to="/wallet"
          className="flex min-w-0 items-center gap-2 text-sm font-bold"
          aria-label="Fungua pochi"
        >
          <Wallet className="size-4 shrink-0 text-aviator-muted" />
          <span className="truncate text-aviator-green">
            {user
              ? wallet.isPending
                ? "…"
                : wallet.isError
                  ? "—"
                  : balance.toLocaleString("en-TZ", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })
              : "—"}
          </span>
          <span className="text-xs text-aviator-muted">TZS</span>
        </Link>
      </div>
      <div
        className="flex min-h-11 items-center gap-3 overflow-x-auto px-4 py-2"
        aria-label="Historia yako ya michezo"
      >
        <History className="size-4 shrink-0 text-aviator-muted" />
        {past.length ? (
          past.map((h) => (
            <span
              key={h.id}
              className={`shrink-0 text-sm font-bold tabular-nums ${Number(h.crash_point ?? h.cashout_multiplier) >= 10 ? "text-aviator-violet" : "text-aviator-cyan"}`}
            >
              {Number(h.status === "cashed" ? h.cashout_multiplier : h.crash_point).toFixed(2)}x
            </span>
          ))
        ) : (
          <span className="text-xs text-aviator-muted">Historia yako</span>
        )}
      </div>
      <div className="px-2 sm:px-4">
        <div
          className="aviator-stage relative aspect-[4/3] overflow-hidden rounded-md border border-aviator-grid sm:aspect-[16/8]"
          aria-label="Uwanja wa ndege"
        >
          <span className="absolute left-4 top-3 text-xs font-bold text-aviator-muted">
            WinPari · 18+
          </span>
          <span className="absolute right-4 top-3 text-xs text-aviator-muted" aria-live="polite">
            {phase === "flying"
              ? "INAPAA"
              : phase === "cashed"
                ? "UMETOA"
                : phase === "crashed"
                  ? "PEPERUKA"
                  : "TAYARI"}
          </span>
          {phase !== "idle" && (
            <svg
              className="absolute inset-0 h-full w-full"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden
            >
              <path
                d={`M4 94 Q ${4 + x * 0.6} 94 ${12 + x} ${88 - y} L ${12 + x} 94 Z`}
                className="fill-aviator-red/15"
              />
              <path
                d={`M4 94 Q ${4 + x * 0.6} 94 ${12 + x} ${88 - y}`}
                className="fill-none stroke-aviator-red"
                strokeWidth=".8"
              />
            </svg>
          )}
          <img
            src={plane}
            width={992}
            height={672}
            alt="Ndege nyekundu ya Aviator"
            className={`aviator-plane-float absolute w-28 -translate-x-1/3 translate-y-1/2 -rotate-12 transition-opacity sm:w-40 ${phase === "crashed" ? "opacity-0" : "opacity-100"}`}
            style={{ left: `${12 + x}%`, bottom: `${12 + y}%` }}
          />
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
            {phase === "idle" ? (
              <>
                <span className="font-display text-5xl font-extrabold italic text-aviator-red sm:text-7xl">
                  Aviator
                </span>
                <span className="text-xs font-semibold text-aviator-muted">TAYARI KUPAA</span>
              </>
            ) : (
              <>
                <span
                  className={`text-5xl font-black tabular-nums sm:text-7xl ${phase === "crashed" ? "text-aviator-red" : phase === "cashed" ? "text-aviator-green" : "text-aviator-foreground"}`}
                >
                  {mult.toFixed(2)}x
                </span>
                <span
                  className={`text-sm font-bold ${phase === "cashed" ? "text-aviator-green" : "text-aviator-red"}`}
                >
                  {phase === "crashed"
                    ? "PEPERUKA!"
                    : phase === "cashed"
                      ? `Umetoa ${money(result?.payout)}`
                      : ""}
                </span>
              </>
            )}
          </div>
          {connectionError && (
            <div
              role="status"
              className="absolute inset-x-3 bottom-3 bg-aviator-panel px-3 py-2 text-center text-xs text-gold"
            >
              Muunganisho umekatika. Tunahakiki mchezo…
            </div>
          )}
        </div>
      </div>
      <div className="mt-3 grid gap-2 md:grid-cols-2" aria-label="Sehemu mbili za dau">
        {stakes.map((stake, index) => (
          <AviatorStakePanel
            key={index}
            index={index}
            stake={stake}
            onChange={(value) =>
              setStakes((previous) => (index === 0 ? [value, previous[1]] : [previous[0], value]))
            }
            onBet={() => {
              void start(index);
            }}
            onCashout={() => {
              void cashout();
            }}
            min={min}
            max={max}
            balance={balance}
            payout={Math.min(roundStake * mult, Number(settings.data?.max_payout ?? 50000000))}
            signedIn={!!user}
            loading={loading || recovering}
            ready={ready}
            locked={locked}
            busy={busy}
            flying={phase === "flying"}
            ownsRound={activePanel === index}
          />
        ))}
      </div>
      <div className="px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-aviator-muted">
          <span>
            Dau: {money(min)} – {money(max)}
          </span>
          <span>Salio la akaunti</span>
        </div>
        {(history.isError || wallet.isError || settings.isError) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              void history.refetch();
              void wallet.refetch();
              void settings.refetch();
            }}
            className="mt-2 text-gold"
          >
            <RefreshCw className="size-4" />
            Jaribu tena
          </Button>
        )}
      </div>
      <AviatorDemoActivity />
      {past.length > 0 && (
        <section className="px-4 py-4">
          <h2 className="mb-3 text-sm font-bold">Michezo yangu</h2>
          <div className="divide-y divide-aviator-grid">
            {past.slice(0, 5).map((h) => (
              <div key={h.id} className="flex items-center justify-between gap-3 py-2 text-xs">
                <span className="text-aviator-muted">Dau {money(h.stake)}</span>
                <span className={h.status === "cashed" ? "text-aviator-green" : "text-aviator-red"}>
                  {h.status === "cashed"
                    ? `Umetoa ${money(h.payout)}`
                    : `Imeruka ${Number(h.crash_point).toFixed(2)}x`}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
