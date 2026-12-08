import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ChevronRight, Ticket, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { RequireAuth } from "@/components/site/RequireAuth";
import { BetStatus, LegDot } from "@/components/site/BetStatus";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ticketTime, errMsg } from "@/lib/format";
import { tsh } from "@/lib/settings-payout";
import { BET_SELECT } from "@/lib/bets";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/my-bets")({
  ssr: false,
  head: () =>
    seo("Mikeka Yangu", "Track your open and settled WinPari bets, payouts and winning receipts."),
  component: () => (
    <RequireAuth>
      <Bets />
    </RequireAuth>
  ),
});
function Bets() {
  const { user } = useAuth();
  const [section, setSection] = useState<"open" | "history">("open");
  const [status, setStatus] = useState<"all" | "won" | "lost" | "void">("all");
  const [search, setSearch] = useState("");
  const q = useQuery({
    queryKey: ["my-bets", user?.id, section, status],
    enabled: !!user,
    refetchInterval: 15000,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      if (!user) return [];
      let r = supabase
        .from("bets")
        .select(BET_SELECT)
        .eq("user_id", user.id)
        .order("placed_at", { ascending: false })
        .limit(100);
      if (section === "open") r = r.eq("status", "pending");
      else if (status !== "all") r = r.eq("status", status);
      else r = r.neq("status", "pending");
      const { data, error } = await r;
      if (error) throw error;
      return data;
    },
  });
  const rows =
    q.data?.filter((b) =>
      `${b.bet_code ?? b.id} ${b.bet_legs.map((l) => l.match_label).join(" ")}`
        .toLowerCase()
        .includes(search.toLowerCase()),
    ) ?? [];
  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <h1 className="flex items-center gap-2 py-1 text-base font-bold">
        <Ticket className="size-4 text-primary" />
        Mikeka Yangu
      </h1>
      <div className="grid grid-cols-2 border-b">
        <Button
          variant="ghost"
          className="sports-tab"
          aria-pressed={section === "open"}
          onClick={() => setSection("open")}
        >
          Open Bets
        </Button>
        <Button
          variant="ghost"
          className="sports-tab"
          aria-pressed={section === "history"}
          onClick={() => setSection("history")}
        >
          Bet History
        </Button>
      </div>
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-2 top-2.5 size-4 text-muted-foreground" />
          <Input
            aria-label="Tafuta tiketi"
            placeholder="Ticket ID / timu"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8 text-xs"
          />
        </div>
        {section === "history" && (
          <select
            aria-label="Bet Result"
            value={status}
            onChange={(e) => {
              const value = e.target.value;
              if (value === "all" || value === "won" || value === "lost" || value === "void")
                setStatus(value);
            }}
            className="rounded-sm border bg-muted px-2 text-xs"
          >
            <option value="all">All Results</option>
            <option value="won">Won</option>
            <option value="lost">Lost</option>
            <option value="void">Void</option>
          </select>
        )}
      </div>
      {q.error && (
        <p role="alert" className="p-3 text-sm text-destructive">
          {errMsg(q.error)}
        </p>
      )}
      {q.isLoading ? (
        <Skeleton className="h-48" />
      ) : !q.error && !rows.length ? (
        <div className="flex flex-col items-center gap-3 py-12 text-muted-foreground">
          <Ticket className="size-10" />
          <p className="text-sm">Hakuna mikeka hapa.</p>
          <Button variant="outline" asChild>
            <Link to="/upcoming">
              Angalia mechi
              <ChevronRight />
            </Link>
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((b) => (
            <Link
              key={b.id}
              to="/bet/$betId"
              params={{ betId: b.id }}
              className="block overflow-hidden rounded-md border bg-card"
            >
              <div
                className={`flex items-center justify-between gap-2 px-3 py-2 ${b.status === "won" ? "bg-primary text-primary-foreground" : "bg-secondary"}`}
              >
                <span className="font-bold">
                  {b.legs_count > 1 ? "Multiple" : "Single"}
                  <span className="ml-2 text-xs opacity-75">{b.legs_count} picks</span>
                </span>
                <span className="flex items-center gap-2">
                  <BetStatus status={b.status} />
                  <ChevronRight className="size-4" />
                </span>
              </div>
              <div className="p-3">
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Total Stake (TZS)</span>
                  <b>{tsh(b.stake)}</b>
                </div>
                <div className="mt-1 flex justify-between text-xs">
                  <span className="text-muted-foreground">
                    {b.status === "pending" ? "To Win" : "Total Return"}
                  </span>
                  <b className="text-primary">
                    {tsh(b.status === "pending" ? b.final_payout : b.payout)}
                  </b>
                </div>
                <div className="mt-3 space-y-1 border-t pt-2">
                  {b.bet_legs.slice(0, 3).map((l) => (
                    <p key={l.id} className="flex items-center gap-2 text-xs">
                      <LegDot result={l.result} />
                      <span className="min-w-0 flex-1 truncate">{l.match_label}</span>
                      <span className="shrink-0 text-muted-foreground">
                        {Number(l.price).toFixed(2)}
                      </span>
                    </p>
                  ))}
                  {b.legs_count > 3 && (
                    <p className="text-xs text-muted-foreground">+{b.legs_count - 3} mechi</p>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap justify-between gap-1 border-t pt-2 text-[10px] text-muted-foreground">
                  <span>
                    #{b.bet_code ?? b.id.slice(0, 8)} · Odds {Number(b.total_odds).toFixed(2)}
                  </span>
                  <time dateTime={b.placed_at}>{ticketTime(b.placed_at)}</time>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
