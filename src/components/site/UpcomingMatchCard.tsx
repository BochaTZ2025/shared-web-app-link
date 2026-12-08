import { Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { kickoff } from "@/lib/format";
import type { MatchRow } from "@/lib/matches";
import { cn } from "@/lib/utils";
import { MatchMarkets } from "./MatchMarkets";

export function UpcomingMatchCard({
  match,
  marketName,
  boosted,
  favorite,
  toggleFavorite,
}: {
  match: MatchRow;
  marketName: string;
  boosted: boolean;
  favorite: boolean;
  toggleFavorite: () => void;
}) {
  return (
    <article
      aria-label={`${match.home.name} vs ${match.away.name}`}
      className="border-b bg-card p-3"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">{kickoff(match.kickoff_at)}</p>
        <Button
          size="icon"
          variant="ghost"
          className="size-7 shrink-0"
          aria-pressed={favorite}
          aria-label={`${favorite ? "Ondoa" : "Hifadhi"} ${match.league.name} kwenye vipendwa`}
          title="Ligi pendwa"
          onClick={toggleFavorite}
        >
          <Star
            className={cn("size-4", favorite ? "fill-gold text-gold" : "text-muted-foreground")}
          />
        </Button>
      </div>
      <div className="space-y-1 text-base font-bold">
        <p className="break-words">{match.home.name}</p>
        <p className="break-words">{match.away.name}</p>
      </div>
      <p className="mb-3 mt-2 break-words text-xs text-muted-foreground">
        {match.league.sport.name} / {match.league.country ?? "Kimataifa"} / {match.league.name}
      </p>
      <MatchMarkets match={match} preferred={marketName} boosted={boosted} />
    </article>
  );
}
