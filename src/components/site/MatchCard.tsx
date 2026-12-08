import type { MatchRow } from "@/lib/matches";
import { kickoff } from "@/lib/format";
import { cn } from "@/lib/utils";
import { MatchMarkets } from "./MatchMarkets";

export function MatchCard({
  m,
  compact = false,
  preferredMarket = "1X2",
}: {
  m: MatchRow;
  allMarkets?: boolean;
  compact?: boolean;
  preferredMarket?: string;
}) {
  return (
    <article
      aria-label={`${m.home.name} vs ${m.away.name}`}
      className={cn("bg-card p-2.5", compact ? "rounded-none" : "rounded-lg border")}
    >
      <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
        {!compact && (
          <span className="min-w-0 truncate">
            {m.league.sport.icon} {m.league.country} / {m.league.name}
          </span>
        )}
        {m.status === "live" ? (
          <span className="flex items-center gap-1.5 font-bold text-live">
            <span className="live-dot" /> LIVE {m.minute ? `${m.minute}'` : ""}
          </span>
        ) : (
          <span className="shrink-0 font-semibold text-muted-foreground">
            {kickoff(m.kickoff_at)}
          </span>
        )}
      </div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="min-w-0 space-y-0.5 font-semibold">
          <p className="break-words text-sm">{m.home.name}</p>
          <p className="break-words text-sm">{m.away.name}</p>
        </div>
        {m.status === "live" && (
          <div className="space-y-0.5 text-right font-display text-lg font-bold text-live">
            <p>{m.home_score ?? 0}</p>
            <p>{m.away_score ?? 0}</p>
          </div>
        )}
      </div>
      <MatchMarkets match={m} preferred={preferredMarket} />
    </article>
  );
}
