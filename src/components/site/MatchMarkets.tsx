import { useState } from "react";
import { ChevronRight, LockKeyhole, Search, Check } from "lucide-react";
import type { Market, MatchRow } from "@/lib/matches";
import { useBetSlip } from "@/lib/betslip";
import { marketGroup, previewMarkets, suppliedMarkets } from "@/lib/market-view";
import { kickoff } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

function MarketRow({ match, market }: { match: MatchRow; market: Market }) {
  const slip = useBetSlip();
  const columns =
    market.odds.length === 2
      ? "grid-cols-2"
      : market.odds.length === 1
        ? "grid-cols-1"
        : "grid-cols-3";
  return (
    <div className="space-y-1.5">
      <p className="flex items-center justify-between gap-2 text-xs font-bold">
        <span>
          {market.name}
          {market.name === "1X2" && (
            <span className="font-normal text-muted-foreground"> | Full Time</span>
          )}
        </span>
        {market.status !== "open" && (
          <LockKeyhole className="size-3 text-muted-foreground" aria-label="Soko limefungwa" />
        )}
      </p>
      <div className={cn("grid gap-1.5", columns)}>
        {market.odds.map((odd) => {
          const picked = slip.has(odd.id);
          const disabled =
            market.status !== "open" ||
            odd.result !== "pending" ||
            !["upcoming", "live"].includes(match.status);
          return (
            <Button
              key={odd.id}
              variant="ghost"
              disabled={disabled}
              aria-pressed={picked}
              aria-label={`${match.home.name} vs ${match.away.name}, ${market.name}, ${odd.label}, ${Number(odd.price).toFixed(2)}`}
              onClick={() =>
                slip.toggle({
                  oddId: odd.id,
                  matchId: match.id,
                  matchLabel: `${match.home.name} vs ${match.away.name}`,
                  marketName: market.name,
                  label: odd.label,
                  price: Number(odd.price),
                })
              }
              className={cn(
                "h-auto min-h-9 min-w-0 justify-between gap-1 rounded-sm border px-2 py-1.5 text-xs",
                picked
                  ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
                  : "border-transparent bg-muted hover:border-primary/40 hover:bg-accent",
              )}
            >
              <span
                className={cn(
                  "min-w-0 whitespace-normal break-words text-left font-medium",
                  !picked && "text-muted-foreground",
                )}
              >
                {odd.label}
              </span>
              <span
                className={cn(
                  "shrink-0 text-sm font-extrabold tabular-nums",
                  !picked && "text-primary",
                )}
              >
                {disabled ? <LockKeyhole className="size-3.5" /> : Number(odd.price).toFixed(2)}
              </span>
            </Button>
          );
        })}
      </div>
    </div>
  );
}

export function MatchMarkets({
  match,
  preferred = "1X2",
  boosted = false,
}: {
  match: MatchRow;
  preferred?: string;
  boosted?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState("Yote");
  const slip = useBetSlip();
  const markets = suppliedMarkets(match.markets);
  const preview = previewMarkets(match.markets, preferred, boosted);
  const groups = ["Yote", ...new Set(markets.map((m) => marketGroup(m.name)))];
  const filtered = markets.filter(
    (m) =>
      (group === "Yote" || marketGroup(m.name) === group) &&
      `${m.name} ${m.odds.map((o) => o.label).join(" ")}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const selections = slip.selections.filter((s) => s.matchId === match.id);
  return (
    <div className="mt-3 space-y-3">
      {preview.map((market) => (
        <MarketRow key={market.id} match={match} market={market} />
      ))}
      {!preview.length && (
        <p className="py-2 text-xs text-muted-foreground">Odds bado hazijatolewa.</p>
      )}
      {markets.length > 0 && (
        <Button
          variant="ghost"
          aria-label={`Masoko yote ya ${match.home.name} vs ${match.away.name}`}
          aria-haspopup="dialog"
          className="h-9 w-full justify-between rounded-none border-t px-0 text-xs font-bold text-primary"
          onClick={() => setOpen(true)}
        >
          <span>
            Masoko yote <span className="ml-1 text-muted-foreground">({markets.length})</span>
          </span>
          <ChevronRight className="size-4" />
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[90dvh] w-[calc(100%-1rem)] max-w-2xl flex-col gap-0 overflow-hidden rounded-lg p-0">
          <div className="shrink-0 border-b bg-card px-4 pb-4 pt-5 pr-10">
            <DialogDescription className="mb-2 text-xs">
              {match.league.country ?? "Kimataifa"} / {match.league.name} ·{" "}
              {kickoff(match.kickoff_at)}
            </DialogDescription>
            <DialogTitle className="space-y-1 text-xl font-bold">
              <span className="block break-words">{match.home.name}</span>
              <span className="block break-words">{match.away.name}</span>
            </DialogTitle>
            {match.status === "live" && (
              <p className="mt-2 font-bold text-live">
                LIVE {match.minute ? `${match.minute}'` : ""} · {match.home_score ?? 0} :{" "}
                {match.away_score ?? 0}
              </p>
            )}
          </div>
          <div className="shrink-0 space-y-3 border-b p-4">
            <div className="relative">
              <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
              <Input
                aria-label="Tafuta soko"
                placeholder="Tafuta soko"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <div className="flex gap-1 overflow-x-auto" aria-label="Aina za masoko">
              {groups.map((item) => (
                <Button
                  key={item}
                  size="sm"
                  variant={group === item ? "default" : "ghost"}
                  aria-pressed={group === item}
                  onClick={() => setGroup(item)}
                  className="shrink-0 rounded-md text-xs"
                >
                  {item}
                </Button>
              ))}
            </div>
          </div>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
            {filtered.map((market) => (
              <MarketRow key={market.id} match={match} market={market} />
            ))}
            {!filtered.length && (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Hakuna soko kwa chaguo hili.
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center justify-between gap-3 border-t bg-card px-4 py-3">
            <span className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
              <Check className="size-4 text-primary" />
              Machaguo kwenye mkeka: {selections.length}
            </span>
            <Button size="sm" onClick={() => setOpen(false)}>
              Tayari
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
