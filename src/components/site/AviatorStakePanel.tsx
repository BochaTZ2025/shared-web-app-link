import { Link } from "@tanstack/react-router";
import { Minus, Plus, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { money } from "@/lib/format";
import { validAviatorStake } from "@/lib/aviator";

type Props = {
  index: number;
  stake: string;
  onChange: (value: string) => void;
  onBet: () => void;
  onCashout: () => void;
  min: number;
  max: number;
  balance: number;
  payout: number;
  signedIn: boolean;
  loading: boolean;
  ready: boolean;
  locked: boolean;
  busy: boolean;
  flying: boolean;
  ownsRound: boolean;
};

export function AviatorStakePanel(p: Props) {
  const amount = Number(p.stake);
  const cashout = p.flying && p.ownsRound;
  return (
    <section
      className="min-w-0 bg-aviator-panel px-3 py-4 sm:px-4"
      aria-label={`Dau ${p.index + 1}`}
    >
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-bold">Dau {p.index + 1}</h2>
        <span className="text-xs text-aviator-muted">TZS</span>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-3">
        <div className="min-w-0 space-y-2">
          <div className="flex h-11 items-center gap-1 rounded-md bg-aviator px-1">
            <Button
              size="icon"
              variant="ghost"
              title="Punguza dau"
              aria-label={`Punguza dau ${p.index + 1}`}
              disabled={p.locked}
              onClick={() => p.onChange(String(Math.max(p.min, (amount || p.min) - p.min)))}
              className="size-8 shrink-0 text-aviator-muted hover:bg-aviator-control"
            >
              <Minus className="size-4" />
            </Button>
            <Input
              type="number"
              inputMode="decimal"
              aria-label={`Kiasi cha dau ${p.index + 1}`}
              min={p.min}
              max={p.max}
              step={p.min}
              value={p.stake}
              disabled={p.locked}
              onChange={(e) => p.onChange(e.target.value)}
              className="h-10 min-w-0 border-0 bg-transparent px-0 text-center text-base font-bold text-aviator-foreground shadow-none md:text-base"
            />
            <Button
              size="icon"
              variant="ghost"
              title="Ongeza dau"
              aria-label={`Ongeza dau ${p.index + 1}`}
              disabled={p.locked}
              onClick={() => p.onChange(String(Math.min(p.max, (amount || 0) + p.min)))}
              className="size-8 shrink-0 text-aviator-muted hover:bg-aviator-control"
            >
              <Plus className="size-4" />
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {[200, 1000, 5000, 20000].map((v) => (
              <Button
                key={v}
                size="sm"
                variant="ghost"
                disabled={p.locked || v < p.min || v > p.max}
                onClick={() => p.onChange(String(v))}
                className="h-8 bg-aviator text-xs text-aviator-muted hover:bg-aviator-control hover:text-aviator-foreground"
              >
                {v.toLocaleString()}
              </Button>
            ))}
          </div>
        </div>
        {!p.signedIn && !p.loading ? (
          <Button
            asChild
            className="h-full min-h-28 whitespace-normal bg-aviator-green px-2 text-aviator-foreground hover:bg-aviator-green/90"
          >
            <Link to="/auth" search={{ mode: "login" }}>
              Ingia / Jisajili
            </Link>
          </Button>
        ) : (
          <Button
            aria-label={cashout ? `Toa pesa dau ${p.index + 1}` : `Weka dau ${p.index + 1}`}
            disabled={
              p.busy ||
              (p.flying
                ? !p.ownsRound
                : !p.ready || !validAviatorStake(amount, p.min, p.max, p.balance))
            }
            onClick={cashout ? p.onCashout : p.onBet}
            className={`h-full min-h-28 min-w-0 flex-col gap-1 whitespace-normal px-2 text-lg font-semibold shadow-lg ${cashout ? "animate-pulse bg-gold text-gold-foreground hover:bg-gold/90" : "bg-aviator-green text-aviator-foreground hover:bg-aviator-green/90"}`}
          >
            {p.busy || p.loading ? (
              <LoaderCircle className="size-6 animate-spin" />
            ) : (
              <>
                <span>{cashout ? "Toa Pesa" : p.flying ? "Subiri" : "Weka dau"}</span>
                <span className="max-w-full break-words text-sm tabular-nums">
                  {money(cashout ? p.payout : Number.isFinite(amount) ? amount : 0)}
                </span>
              </>
            )}
          </Button>
        )}
      </div>
      {p.signedIn && p.ready && amount > p.balance && !p.flying && (
        <p className="mt-3 text-xs text-gold">
          Salio halitoshi.{" "}
          <Link to="/wallet" className="font-bold underline">
            Weka pesa
          </Link>
        </p>
      )}
    </section>
  );
}
