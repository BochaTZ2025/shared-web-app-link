import { useQuery } from "@tanstack/react-query";
import { getSportFeed } from "@/lib/sportapi.functions";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { RefreshCw } from "lucide-react";

export function SportApiFixtures({ liveOnly = false }: { liveOnly?: boolean }) {
  const feed = useQuery({
    queryKey: ["sportapi", "fixtures"],
    queryFn: () => getSportFeed(),
    staleTime: 300000,
    refetchInterval: 300000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const rows = (feed.data?.fixtures ?? []).filter((f) => !liveOnly || f.status === "LIVE");
  const time = new Intl.DateTimeFormat("sw-TZ", {
    timeZone: "Africa/Dar_es_Salaam",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return (
    <section className="border-t bg-card">
      <div className="flex items-center justify-between border-b px-3 py-2">
        <h2 className="text-sm font-bold">{liveOnly ? "Matokeo Live" : "Mechi na Matokeo"}</h2>
        <Button
          size="icon"
          variant="ghost"
          aria-label="Sasisha mechi"
          title="Sasisha mechi"
          disabled={feed.isFetching}
          onClick={() => feed.refetch()}
        >
          <RefreshCw
            className={
              feed.isFetching ? "size-4 animate-spin motion-reduce:animate-none" : "size-4"
            }
          />
        </Button>
      </div>
      {feed.isLoading ? (
        <Skeleton className="h-24" />
      ) : feed.data?.error || feed.error ? (
        <p role="status" className="px-3 py-4 text-xs text-muted-foreground">
          {feed.data?.error ?? "Imeshindikana kuleta mechi; jaribu tena."}
        </p>
      ) : !rows.length ? (
        <p className="px-3 py-4 text-xs text-muted-foreground">Hakuna mechi kwa sasa.</p>
      ) : (
        <div className="divide-y">
          {rows.map((f) => (
            <div key={f.id} className="px-3 py-3">
              <div className="mb-2 flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
                <span className="min-w-0 truncate">
                  {f.league_zone} · {f.league_name}
                </span>
                <span className="shrink-0">
                  {f.status === "LIVE"
                    ? `LIVE ${f.minute ?? ""}`
                    : time.format(new Date(f.kickoff_utc))}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0 space-y-1">
                  <p className="break-words">{f.home_team}</p>
                  <p className="break-words">{f.away_team}</p>
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  {f.status === "LIVE" ? (
                    <div className="space-y-1 font-bold text-live">
                      <p>{f.home_score ?? "—"}</p>
                      <p>{f.away_score ?? "—"}</p>
                    </div>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </div>
              </div>
              <p className="mt-2 text-[10px] text-muted-foreground">Odds hazipatikani</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
