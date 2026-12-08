import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Activity, CalendarDays, Timer, TrendingUp, X } from "lucide-react";
import { matchesQuery } from "@/lib/matches";
import { errMsg } from "@/lib/format";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { LeagueBrowserButton } from "./LeagueBrowser";
import { useFavoriteLeagues } from "./LeagueMatches";
import { UpcomingMatchCard } from "./UpcomingMatchCard";

export function UpcomingMatches() {
  const [sport, setSport] = useState("football");
  const [market, setMarket] = useState("1X2");
  const [day, setDay] = useState("all");
  const [popular, setPopular] = useState(false);
  const [boosted, setBoosted] = useState(false);
  const [league, setLeague] = useState<{ id: string; name: string } | null>(null);
  const { favs, toggle } = useFavoriteLeagues();
  const query = useQuery(
    matchesQuery({ status: "upcoming", sport, ...(league ? { league: league.id } : {}) }),
  );
  const dates = [
    ...new Set(
      (query.data ?? []).map((m) =>
        new Date(m.kickoff_at).toLocaleDateString("en-CA", { timeZone: "Africa/Dar_es_Salaam" }),
      ),
    ),
  ].sort();
  const markets = [
    ...new Set(["1X2", ...(query.data ?? []).flatMap((m) => m.markets.map((k) => k.name))]),
  ];
  const hasBoosted = (query.data ?? []).some((m) => m.markets.some((k) => /1UP|2UP/i.test(k.name)));
  const rows = (query.data ?? [])
    .filter(
      (m) =>
        (!popular || m.featured) &&
        (day === "all" ||
          new Date(m.kickoff_at).toLocaleDateString("en-CA", {
            timeZone: "Africa/Dar_es_Salaam",
          }) === day),
    )
    .sort(
      (a, b) =>
        Number(favs.has(b.league.id)) - Number(favs.has(a.league.id)) ||
        a.kickoff_at.localeCompare(b.kickoff_at),
    );
  return (
    <div className="space-y-3">
      <nav aria-label="Mechi zijazo" className="flex border-b bg-card text-foreground">
        <Button
          variant="ghost"
          aria-pressed={!popular}
          onClick={() => setPopular(false)}
          className="sports-tab h-10 flex-1 text-xs font-bold"
        >
          <Timer className="size-4" />
          UPCOMING
        </Button>
        <Button
          variant="ghost"
          aria-pressed={popular}
          onClick={() => setPopular(true)}
          className="sports-tab h-10 flex-1 text-xs font-bold"
        >
          <TrendingUp className="size-4" />
          POPULAR
        </Button>
        <Button variant="ghost" asChild className="h-10 flex-1 rounded-none text-xs font-bold">
          <Link to="/live">
            <Activity className="size-4" />
            LIVE
          </Link>
        </Button>
      </nav>
      <div className="flex items-center gap-1.5">
        <Select
          value={sport}
          onValueChange={(value) => {
            setSport(value);
            setLeague(null);
            setMarket("1X2");
            setDay("all");
          }}
        >
          <SelectTrigger aria-label="Mchezo" className="h-10 w-16 shrink-0 bg-card px-2">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="football">⚽</SelectItem>
            <SelectItem value="basketball">🏀</SelectItem>
            <SelectItem value="tennis">🎾</SelectItem>
            <SelectItem value="efootball">🎮</SelectItem>
          </SelectContent>
        </Select>
        <LeagueBrowserButton onSelect={setLeague} />
        <Select value={market} onValueChange={setMarket}>
          <SelectTrigger aria-label="Markets" className="h-10 min-w-0 flex-1 bg-card px-2">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {markets.map((name) => (
              <SelectItem key={name} value={name}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={day} onValueChange={setDay}>
          <SelectTrigger aria-label="Tarehe ya mechi" className="h-10 w-14 shrink-0 bg-card px-2">
            <CalendarDays className="size-4" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tarehe zote</SelectItem>
            {dates.map((date) => (
              <SelectItem key={date} value={date}>
                {date}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {league && (
        <Button
          variant="secondary"
          className="h-auto max-w-full whitespace-normal text-left text-xs"
          onClick={() => setLeague(null)}
        >
          {league.name}
          <X className="size-4 shrink-0" />
        </Button>
      )}
      {hasBoosted && (
        <div className="flex items-center justify-between border-y py-3">
          <label htmlFor="upcoming-boosted" className="text-sm">
            Show 1UP &amp; 2UP
          </label>
          <Switch id="upcoming-boosted" checked={boosted} onCheckedChange={setBoosted} />
        </div>
      )}
      {query.isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-52 rounded-lg" />
          ))}
        </div>
      ) : query.error ? (
        <p role="alert" className="py-6 text-sm text-destructive">
          {errMsg(query.error)}
        </p>
      ) : rows.length ? (
        <div className="grid items-start gap-x-3 gap-y-2 lg:grid-cols-2">
          {rows.map((match) => (
            <UpcomingMatchCard
              key={match.id}
              match={match}
              marketName={market}
              boosted={boosted}
              favorite={favs.has(match.league.id)}
              toggleFavorite={() => toggle(match.league.id)}
            />
          ))}
        </div>
      ) : (
        <p className="py-10 text-center text-sm text-muted-foreground">
          Hakuna mechi kwa chaguo hili.
        </p>
      )}
    </div>
  );
}
