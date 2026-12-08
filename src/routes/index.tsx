import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  Activity,
  Gamepad2,
  Gift,
  Receipt,
  Plane,
  ChevronRight,
  Search,
  Star,
  SlidersHorizontal,
} from "lucide-react";
import { homeMatchRows } from "@/lib/home-matches";
import { matchesQuery, type MatchRow } from "@/lib/matches";
import { MatchCard } from "@/components/site/MatchCard";
import { LeagueMatches } from "@/components/site/LeagueMatches";
import { LeagueBrowserButton } from "@/components/site/LeagueBrowser";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { seo } from "@/lib/seo";
import { errMsg } from "@/lib/format";
import { cn } from "@/lib/utils";
import aviator from "@/assets/aviator-cover.jpg";
import stadium from "@/assets/hero-stadium.jpg";

export type Homepage = { featured_leagues?: string[]; strip_text?: string; strip_url?: string };
export const Route = createFileRoute("/")({
  head: () =>
    seo(
      "Sports, Live & Games",
      "WinPari: mechi za leo, matokeo ya moja kwa moja, odds na michezo ya kasino.",
    ),
  component: Index,
});
function Index() {
  return <HomePage />;
}
const TILES = [
  { to: "/casino", title: "Lucky Games", image: "/images/casino/fruits.jpg" },
  { to: "/virtuals", title: "Virtuals", image: "/images/casino/lion.jpg" },
  { to: "/upcoming", title: "Football", image: stadium },
  { to: "/aviator", title: "Aviator", image: aviator },
  { to: "/casino", title: "Casino", image: "/images/casino/roulette.jpg" },
  { to: "/promotions", title: "Ofa", image: "/images/casino/golden7.jpg" },
] as const;
const SPORTS = [
  { slug: "football", name: "Football" },
  { slug: "efootball", name: "eFootball" },
  { slug: "basketball", name: "Basketball" },
  { slug: "tennis", name: "Tennis" },
];
function HomePage() {
  const all = useQuery(matchesQuery());
  const rows = all.data ?? [];
  const [featured, setFeatured] = useState("Matches");
  const [league, setLeague] = useState<string | null>(null);
  const leagues = useMemo(
    () => [...new Map(rows.map((m) => [m.league.id, m.league])).values()].slice(0, 12),
    [rows],
  );
  const picks = rows
    .filter((m) => (!league || m.league.id === league) && m.markets.some((k) => k.odds.length))
    .sort((a, b) => Number(b.status === "live") - Number(a.status === "live"))
    .slice(0, 4);
  return (
    <div className="space-y-3">
      <h1 className="sr-only">WinPari Sports</h1>
      <div className="site-tabs flex gap-2 overflow-x-auto py-1">
        {TILES.map((tile) => (
          <Link to={tile.to} key={tile.title} className="discovery-tile">
            <img src={tile.image} alt={tile.title} />
            <span>{tile.title}</span>
          </Link>
        ))}
      </div>
      <div className="flex justify-around border-b pb-2 text-[10px] text-muted-foreground">
        {[
          { to: "/upcoming", name: "All Sports", icon: Gamepad2 },
          { to: "/live", name: "Live", icon: Activity },
          { to: "/betslip", name: "Load Code", icon: Receipt },
          { to: "/aviator", name: "Aviator", icon: Plane },
          { to: "/virtuals", name: "Virtuals", icon: Gamepad2 },
          { to: "/promotions", name: "Ofa", icon: Gift },
        ].map(({ to, name, icon: Icon }) => (
          <Link key={name} to={to} className="flex flex-col items-center gap-1 px-1">
            <Icon className="size-4" />
            {name}
          </Link>
        ))}
      </div>
      <div className="grid grid-cols-3 divide-x divide-border border-b text-center text-[11px] font-bold uppercase leading-tight">
        <Link to="/upcoming" className="border-t-2 border-nav py-3">
          Mpira
          <br />
          wa leo
        </Link>
        <Link to="/upcoming" className="border-t-2 border-nav py-3">
          Mechi
          <br />
          zijazo
        </Link>
        <Link
          to="/sport/$slug"
          params={{ slug: "football" }}
          className="border-t-2 border-nav py-3"
        >
          Football
          <br />
          Ligi zote
        </Link>
      </div>
      <section>
        <div className="flex items-center gap-2 border-b">
          <h2 className="mr-auto text-base font-bold">Featured</h2>
          {["Matches", "Games", "Codes"].map((t) => (
            <Button
              key={t}
              size="sm"
              variant="ghost"
              className={cn("sports-tab px-2 text-xs", featured === t && "text-primary")}
              aria-pressed={featured === t}
              onClick={() => setFeatured(t)}
            >
              {t}
            </Button>
          ))}
          <LeagueBrowserButton onSelect={(l) => setLeague(l.id)} />
        </div>
        {featured === "Matches" ? (
          <>
            <div className="site-tabs my-2 flex gap-2 overflow-x-auto">
              <Button
                size="sm"
                variant="secondary"
                className="shrink-0 rounded-full text-[11px]"
                onClick={() => setLeague(null)}
                aria-pressed={!league}
              >
                <Star className="size-3" />
                All
              </Button>
              {leagues.map((l) => (
                <Button
                  key={l.id}
                  size="sm"
                  variant={league === l.id ? "default" : "secondary"}
                  className="shrink-0 rounded-full text-[11px]"
                  onClick={() => setLeague(l.id)}
                >
                  <span>{l.sport.icon}</span>
                  {l.name}
                </Button>
              ))}
            </div>
            {all.isLoading ? (
              <Skeleton className="h-44" />
            ) : picks.length ? (
              <div className="site-tabs flex gap-2 overflow-x-auto">
                {picks.map((m) => (
                  <div key={m.id} className="w-full min-w-[280px] max-w-sm shrink-0">
                    <MatchCard m={m} />
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-5 text-center text-xs text-muted-foreground">
                Hakuna mechi kwa sasa.
              </p>
            )}
          </>
        ) : featured === "Games" ? (
          <div className="site-tabs flex gap-2 overflow-x-auto py-3">
            {TILES.filter((t) => ["Aviator", "Casino", "Virtuals"].includes(t.title)).map((t) => (
              <Link to={t.to} key={t.title} className="discovery-tile">
                <img src={t.image} alt={t.title} />
                <span>{t.title}</span>
              </Link>
            ))}
          </div>
        ) : (
          <div className="flex items-center justify-between py-5">
            <span className="text-sm text-muted-foreground">Code za mikeka</span>
            <Button size="sm" asChild>
              <Link to="/betslip">
                <Receipt />
                Load Code
              </Link>
            </Button>
          </div>
        )}
      </section>
      {all.error && <p className="p-3 text-sm text-destructive">{errMsg(all.error)}</p>}
      <SportsBand title="Live" status="live" rows={rows} loading={all.isLoading} />
      <SportsBand title="Sports" status="upcoming" rows={rows} loading={all.isLoading} />
    </div>
  );
}
function SportsBand({
  title,
  status,
  rows,
  loading,
}: {
  title: string;
  status: "live" | "upcoming";
  rows: MatchRow[];
  loading: boolean;
}) {
  const [sport, setSport] = useState("football");
  const [market, setMarket] = useState("1X2");
  const [league, setLeague] = useState<string | null>(null);
  const list = homeMatchRows(rows, status, sport, league);
  return (
    <section className="border-t bg-card">
      <div className="site-tabs flex items-center gap-1 overflow-x-auto border-b px-2">
        <h2 className="mr-1 shrink-0 text-base font-bold">{title}</h2>
        {SPORTS.map((s) => (
          <Button
            key={s.slug}
            size="sm"
            variant="ghost"
            className="sports-tab shrink-0 px-2 text-xs"
            aria-pressed={sport === s.slug}
            onClick={() => setSport(s.slug)}
          >
            {s.name}
          </Button>
        ))}
      </div>
      {status === "upcoming" && (
        <div className="flex items-center justify-between border-b px-2 py-1">
          <span className="border-b-2 border-primary py-2 text-xs font-bold">Highlights</span>
          <Button asChild size="sm" variant="ghost">
            <Link to="/upcoming">Today</Link>
          </Button>
          <LeagueBrowserButton onSelect={(l) => setLeague(l.id)} />
          {league && (
            <Button size="sm" variant="ghost" onClick={() => setLeague(null)}>
              All
            </Button>
          )}
        </div>
      )}
      <div className="site-tabs flex gap-1 overflow-x-auto border-b px-1">
        {["1X2", "Over/Under", "DC", "1st Half"].map((t) => (
          <Button
            key={t}
            size="sm"
            variant="ghost"
            aria-pressed={market === t}
            onClick={() => setMarket(t)}
            className="sports-tab shrink-0 px-2 text-[11px]"
          >
            {t}
          </Button>
        ))}
      </div>
      {loading ? (
        <Skeleton className="h-40" />
      ) : list.length ? (
        <LeagueMatches rows={list} preferredMarket={market} />
      ) : (
        <p className="py-6 text-center text-xs text-muted-foreground">Hakuna mechi kwa sasa.</p>
      )}
      <Button variant="ghost" className="w-full justify-end text-xs text-primary" asChild>
        <Link to={status === "live" ? "/live" : "/upcoming"}>
          Mechi zote
          <ChevronRight className="size-4" />
        </Link>
      </Button>
    </section>
  );
}
