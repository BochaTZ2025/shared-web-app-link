import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Globe2, Search, Trophy } from "lucide-react";
import { matchesQuery, type MatchRow } from "@/lib/matches";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { errMsg } from "@/lib/format";

const SPORTS = [
  { slug: "football", label: "Football", icon: "⚽" },
  { slug: "basketball", label: "Basketball", icon: "🏀" },
  { slug: "efootball", label: "eFootball", icon: "🎮" },
  { slug: "tennis", label: "Tennis", icon: "🎾" },
];

export function LeagueBrowser({ onSelect }: { onSelect: (league: MatchRow["league"]) => void }) {
  const [sport, setSport] = useState("football");
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const q = useQuery(matchesQuery({ limit: 400 }));
  const catalogue = useQuery({
    queryKey: ["league-catalogue"],
    staleTime: 60000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("leagues")
        .select("id,name,country,sport:sports(id,name,slug,icon)")
        .eq("active", true)
        .order("country")
        .order("name");
      if (error) throw error;
      return data;
    },
  });
  const term = search.trim().toLowerCase();
  const groups = new Map<
    string,
    {
      country: string;
      leagues: { league: MatchRow["league"]; matches: MatchRow[] }[];
      count: number;
    }
  >();
  for (const league of catalogue.data ?? []) {
    if (!league.sport || league.sport.slug !== sport) continue;
    const matches = (q.data ?? []).filter((m) => m.league.id === league.id);
    if (
      term &&
      ![
        league.country ?? "",
        league.name,
        ...matches.flatMap((m) => [m.home.name, m.away.name]),
      ].some((n) => n.toLowerCase().includes(term))
    )
      continue;
    const country = league.country || "Kimataifa";
    const group = groups.get(country) ?? { country, leagues: [], count: 0 };
    group.leagues.push({ league, matches });
    group.count += matches.length;
    groups.set(country, group);
  }
  const countries = [...groups.values()].sort((a, b) => a.country.localeCompare(b.country));
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        className="flex shrink-0 gap-1 overflow-x-auto border-b px-3 py-3"
        aria-label="Chagua mchezo"
      >
        {SPORTS.map((item) => (
          <Button
            key={item.slug}
            size="sm"
            variant={sport === item.slug ? "default" : "ghost"}
            aria-pressed={sport === item.slug}
            onClick={() => setSport(item.slug)}
            className="shrink-0 rounded-full px-2 text-[11px]"
          >
            <span>{item.icon}</span>
            {item.label}
          </Button>
        ))}
      </div>
      <div className="relative mx-3 my-3 shrink-0">
        <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
        <Input
          aria-label="Tafuta nchi au ligi"
          placeholder="Tafuta nchi, ligi au timu"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="pl-9"
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-4">
        {catalogue.isLoading ? (
          <Skeleton className="m-3 h-64" />
        ) : catalogue.error ? (
          <p className="p-4 text-sm text-destructive">{errMsg(catalogue.error)}</p>
        ) : !countries.length ? (
          <p className="p-6 text-center text-sm text-muted-foreground">
            Hakuna ligi zinazopatikana.
          </p>
        ) : (
          countries.map(({ country, leagues, count }) => {
            const open = !!term || expanded.has(country);
            return (
              <div key={country} className="border-b border-border/50">
                <Button
                  variant="ghost"
                  aria-expanded={open}
                  onClick={() =>
                    setExpanded((previous) => {
                      const next = new Set(previous);
                      if (next.has(country)) next.delete(country);
                      else next.add(country);
                      return next;
                    })
                  }
                  className="h-auto min-h-11 w-full justify-between rounded-none px-3 py-2 text-left"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Globe2 className="text-primary" />
                    <span className="whitespace-normal text-xs font-semibold">{country}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3 text-muted-foreground">
                    <span className="text-xs">{leagues.length}</span>
                    <ChevronDown
                      className={cn(
                        "transition-transform motion-reduce:transition-none",
                        open && "rotate-180",
                      )}
                    />
                  </span>
                </Button>
                {open && (
                  <div className="bg-muted/60 py-1">
                    {leagues.map(({ league, matches }) => (
                      <Button
                        key={league.id}
                        variant="ghost"
                        onClick={() => onSelect(league)}
                        className="h-auto min-h-11 w-full justify-between rounded-none py-2 pl-9 pr-3 text-left"
                      >
                        <span className="min-w-0 whitespace-normal text-xs">{league.name}</span>
                        <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                          {matches.length}
                          <ChevronRight />
                        </span>
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export function LeagueBrowserButton({
  onSelect,
}: {
  onSelect: (league: MatchRow["league"]) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm">
          <Trophy />
          Nchi na ligi
          <ChevronDown />
        </Button>
      </SheetTrigger>
      <SheetContent
        side="left"
        className="flex w-full max-w-sm flex-col gap-0 p-0"
        aria-describedby={undefined}
      >
        <SheetTitle className="shrink-0 border-b px-4 py-4 pr-12 font-display text-xl">
          WinPari · Ligi
        </SheetTitle>
        <LeagueBrowser
          onSelect={(league) => {
            onSelect(league);
            setOpen(false);
          }}
        />
      </SheetContent>
    </Sheet>
  );
}
export function CountrySidebar() {
  const navigate = useNavigate();
  return (
    <aside className="hidden min-w-0 xl:block">
      <div className="sticky top-32 flex max-h-[calc(100dvh-9rem)] flex-col border bg-card">
        <h2 className="border-b p-3 font-display text-xl font-bold">WinPari · Ligi</h2>
        <LeagueBrowser
          onSelect={(league) => {
            navigate({ to: "/search", search: { league: league.id, q: league.name } });
          }}
        />
      </div>
    </aside>
  );
}
