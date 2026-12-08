import { useQuery } from "@tanstack/react-query";
import { matchesQuery, type MatchFilter } from "@/lib/matches";
import { LeagueMatches } from "./LeagueMatches";
import { LeagueBrowserButton } from "./LeagueBrowser";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import { X } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { errMsg } from "@/lib/format";

export function MatchList({
  filter,
  allMarkets,
  empty = "No matches available right now.",
}: {
  filter: MatchFilter;
  allMarkets?: boolean;
  empty?: string;
}) {
  const q = useQuery(matchesQuery(filter));
  const [league, setLeague] = useState<{ id: string; name: string } | null>(null);
  const [search, setSearch] = useState("");
  if (q.isLoading)
    return (
      <div className="grid gap-3 md:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-36 rounded-xl" />
        ))}
      </div>
    );
  if (q.error)
    return (
      <p className="rounded-lg bg-destructive/10 p-4 text-sm text-destructive">{errMsg(q.error)}</p>
    );
  if (!q.data?.length)
    return (
      <p className="rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
        {empty}
      </p>
    );
  const term = search.trim().toLowerCase();
  const rows = q.data.filter(
    (m) =>
      (!league || m.league.id === league.id) &&
      (!term ||
        [m.home.name, m.away.name, m.league.name, m.league.country ?? ""].some((value) =>
          value.toLowerCase().includes(term),
        )),
  );
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 pb-2">
        <LeagueBrowserButton onSelect={setLeague} />
        <Input
          aria-label="Tafuta mechi"
          placeholder="Tafuta timu au ligi"
          className="min-w-0 flex-1 basis-40"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        {league && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setLeague(null)}
            className="h-auto max-w-full whitespace-normal py-2"
          >
            {league.name}
            <X />
          </Button>
        )}
      </div>
      <div
        className="flex items-center justify-end gap-2 text-[11px] text-muted-foreground"
        aria-live="polite"
      >
        <span
          className={
            q.isFetching
              ? "size-1.5 animate-pulse rounded-full bg-gold"
              : "size-1.5 rounded-full bg-live"
          }
        />
        {q.isFetching ? "Inasasisha…" : `${rows.length} mechi`}
      </div>
      {rows.length ? (
        <LeagueMatches rows={rows} allMarkets={!!allMarkets} />
      ) : (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Hakuna mechi kwa chaguo hili.
        </p>
      )}
    </div>
  );
}
