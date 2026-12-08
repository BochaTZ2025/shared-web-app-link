import { useEffect, useState } from "react";
import { ChevronDown, Star, Trophy } from "lucide-react";
import type { MatchRow } from "@/lib/matches";
import { groupMatchesByLeague } from "@/lib/league-groups";
import { Button } from "@/components/ui/button";
import { MatchCard } from "./MatchCard";
import { cn } from "@/lib/utils";

const KEY = "sportwin-favorite-leagues";

export function useFavoriteLeagues() {
  const [favs, setFavs] = useState<Set<string>>(new Set());
  useEffect(() => {
    try {
      setFavs(new Set(JSON.parse(localStorage.getItem(KEY) ?? "[]")));
    } catch {
      /* ignore */
    }
    const sync = (e: StorageEvent) => {
      if (e.key === KEY)
        try {
          setFavs(new Set(JSON.parse(e.newValue ?? "[]")));
        } catch {
          /* ignore */
        }
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  const toggle = (id: string) =>
    setFavs((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      localStorage.setItem(KEY, JSON.stringify([...next]));
      return next;
    });
  return { favs, toggle };
}

export function LeagueMatches({
  rows,
  allMarkets = false,
  preferredMarket = "1X2",
}: {
  rows: MatchRow[];
  allMarkets?: boolean;
  preferredMarket?: string;
}) {
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const { favs, toggle } = useFavoriteLeagues();
  const groups = groupMatchesByLeague(rows);
  const favGroups = groups.filter((g) => favs.has(g.league.id));
  const otherGroups = groups.filter((g) => !favs.has(g.league.id));

  const render = ({ league, matches }: (typeof groups)[number]) => {
    const open = !closed.has(league.id);
    const fav = favs.has(league.id);
    return (
      <section key={league.id} aria-label={`${league.country ?? "Kimataifa"} · ${league.name}`}>
        <div className="flex items-stretch border-b bg-secondary">
          <Button
            variant="ghost"
            aria-expanded={open}
            onClick={() =>
              setClosed((previous) => {
                const next = new Set(previous);
                if (next.has(league.id)) next.delete(league.id);
                else next.add(league.id);
                return next;
              })
            }
            className="h-auto min-h-12 flex-1 justify-between gap-3 rounded-none px-3 py-2 text-left hover:bg-accent"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Trophy className="text-primary" />
              <span className="min-w-0 whitespace-normal">
                <span className="block text-[10px] font-medium uppercase text-muted-foreground">
                  {league.country ?? "Kimataifa"}
                </span>
                <span className="block text-sm font-bold">{league.name}</span>
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-2">
              <span className="text-xs text-muted-foreground">{matches.length}</span>
              <ChevronDown
                className={cn(
                  "transition-transform motion-reduce:transition-none",
                  open && "rotate-180",
                )}
              />
            </span>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-pressed={fav}
            aria-label={
              fav
                ? `Ondoa ${league.name} kwenye vipendwa`
                : `Hifadhi ${league.name} kwenye vipendwa`
            }
            onClick={() => toggle(league.id)}
            className="h-auto w-12 rounded-none hover:bg-accent"
          >
            <Star className={cn(fav ? "fill-primary text-primary" : "text-muted-foreground")} />
          </Button>
        </div>
        {open && (
          <div className="divide-y border-b bg-card">
            {matches.map((m) => (
              <MatchCard
                key={m.id}
                m={m}
                allMarkets={allMarkets}
                preferredMarket={preferredMarket}
                compact
              />
            ))}
          </div>
        )}
      </section>
    );
  };

  return (
    <div className="space-y-4">
      {favGroups.length > 0 && (
        <div className="space-y-4">
          <h3 className="flex items-center gap-2 px-1 text-sm font-bold">
            <Star className="size-4 fill-primary text-primary" />
            Ligi Unazopenda
          </h3>
          {favGroups.map(render)}
          {otherGroups.length > 0 && (
            <h3 className="px-1 pt-2 text-sm font-bold text-muted-foreground">Ligi Nyingine</h3>
          )}
        </div>
      )}
      {otherGroups.map(render)}
    </div>
  );
}
