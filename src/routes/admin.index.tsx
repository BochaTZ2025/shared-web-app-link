import { seo } from "@/lib/seo";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageTitle } from "@/components/site/RequireAuth";
import { Skeleton } from "@/components/ui/skeleton";
import { errMsg, money } from "@/lib/format";
import { statementDate } from "@/lib/statement";
import { useServerFn } from "@tanstack/react-start";
import { TrendingUp, Users, Activity, Wallet, ArrowUpRight } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { integrationHealth } from "@/lib/withdrawals.functions";

export const Route = createFileRoute("/admin/")({
  head: () => ({
    meta: [
      ...seo("Admin overview", "Review WinPari activity and financial totals.").meta,
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Dashboard,
});

type K =
  | "total_users"
  | "active_users"
  | "suspended_users"
  | "total_matches"
  | "live_matches"
  | "upcoming_matches"
  | "pending_bets"
  | "won_bets"
  | "lost_bets"
  | "total_stakes"
  | "total_payouts"
  | "total_deposits"
  | "pending_transactions"
  | "successful_withdrawals"
  | "wallet_liability"
  | "ledger_total";
type Stats = { [k in K]: number } & {
  daily: { day: string; stakes: number; payouts: number; bets: number }[];
};

function Dashboard() {
  const q = useQuery({
    queryKey: ["admin-stats"],
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_stats");
      if (error) throw error;
      return data as unknown as Stats;
    },
  });
  const revenue = useQuery({
    queryKey: ["admin-revenue"],
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_revenue_report");
      if (error) throw error;
      return data as { revenue: number; started_at: string };
    },
  });
  if (q.isLoading) return <Skeleton className="h-96" />;
  if (q.error) return <p className="text-destructive">{errMsg(q.error)}</p>;
  const s = q.data;
  if (!s) return null;
  const ggr = Number(revenue.data?.revenue ?? 0);
  const diff = Number(s.ledger_total) - Number(s.wallet_liability);
  const max = Math.max(1, ...s.daily.map((d) => Math.max(Number(d.stakes), Number(d.payouts))));

  const cards: [string, string | number, string?][] = [
    ["Registered users", s.total_users],
    ["Active users (30d)", s.active_users],
    ["Suspended users", s.suspended_users],
    ["Total matches", s.total_matches],
    ["Live matches", s.live_matches],
    ["Upcoming matches", s.upcoming_matches],
    ["Pending bets", s.pending_bets],
    ["Won bets", s.won_bets],
    ["Lost bets", s.lost_bets],
    ["Total deposits", money(s.total_deposits)],
    ["Pending transactions", s.pending_transactions],
    ["Successful withdrawals", money(s.successful_withdrawals)],
    ["Total stakes", money(s.total_stakes)],
    ["Total payouts", money(s.total_payouts)],
    ["Wallet liability", money(s.wallet_liability)],
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b pb-4">
        <div>
          <p className="text-xs font-bold uppercase text-primary">WinPari</p>
          <h1 className="text-4xl font-bold">Muhtasari wa biashara</h1>
        </div>
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="size-2 rounded-full bg-primary" />
          Takwimu za sasa
        </span>
      </div>
      <section className="grid gap-0 border-y bg-card sm:grid-cols-[2fr_1fr_1fr]">
        <div className="border-b border-l-4 border-l-primary p-5 sm:border-b-0">
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <TrendingUp className="size-4" />
            Mapato (GGR)
          </p>
          <p
            data-testid="admin-revenue"
            className={`mt-2 font-display text-4xl font-bold tabular-nums ${ggr < 0 ? "text-destructive" : "text-primary"}`}
          >
            {revenue.isLoading ? "…" : revenue.error ? "—" : money(ggr)}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            {revenue.data
              ? `Kuanzia ${statementDate(revenue.data.started_at)} · Tanzania`
              : revenue.error
                ? errMsg(revenue.error)
                : "Inapakia…"}
          </p>
        </div>
        <Link to="/admin/users" className="border-b p-5 sm:border-b-0 sm:border-l">
          <Users className="mb-2 size-5 text-muted-foreground" />
          <p className="text-3xl font-bold">{s.total_users}</p>
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            Wateja wote
            <ArrowUpRight className="size-3" />
          </p>
        </Link>
        <Link to="/admin/matches" className="p-5 sm:border-l">
          <Activity className="mb-2 size-5 text-live" />
          <p className="text-3xl font-bold">{s.live_matches}</p>
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            Mechi mubashara
            <ArrowUpRight className="size-3" />
          </p>
        </Link>
      </section>
      <Link
        to="/admin/bets"
        className="flex items-center justify-between border-y py-4 font-semibold text-primary"
      >
        Mikeka ya wateja <ArrowUpRight className="size-5" />
      </Link>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {cards.map(([label, value, cls]) => (
          <div key={label} className="min-w-0 rounded-md border bg-card p-3">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className={`font-display text-xl font-bold break-words ${cls ?? ""}`}>{value}</p>
          </div>
        ))}
      </div>
      <div className="border-t pt-5">
        <h2 className="flex items-center gap-2 text-xl font-bold">
          <Wallet className="size-5" />
          Uhakiki wa salio
        </h2>
        <div className="mt-2 grid gap-2 text-sm sm:grid-cols-3">
          <div>
            Ledger total (all successful + pending entries)
            <br />
            <b>{money(s.ledger_total)}</b>
          </div>
          <div>
            Sum of wallet balances
            <br />
            <b>{money(s.wallet_liability)}</b>
          </div>
          <div>
            Difference
            <br />
            <b className={diff === 0 ? "text-primary" : "text-destructive"}>
              {money(diff)} {diff === 0 ? "✓ Balanced" : "⚠ Investigate"}
            </b>
          </div>
        </div>
      </div>
      <div className="border-t pt-5">
        <h2 className="mb-3 text-xl font-bold uppercase">Stakes vs payouts — last 14 days</h2>
        <div className="flex h-48 items-end gap-1.5">
          {s.daily.map((d) => (
            <div
              key={d.day}
              className="flex flex-1 flex-col items-center gap-1"
              title={`${d.day}: stakes ${d.stakes}, payouts ${d.payouts}, ${d.bets} bets`}
            >
              <div className="flex h-40 w-full items-end gap-0.5">
                <div
                  className="flex-1 rounded-t bg-primary"
                  style={{ height: `${(Number(d.stakes) / max) * 100}%` }}
                />
                <div
                  className="flex-1 rounded-t bg-gold"
                  style={{ height: `${(Number(d.payouts) / max) * 100}%` }}
                />
              </div>
              <span className="text-[9px] text-muted-foreground">{d.day.slice(5)}</span>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          <span className="text-primary">■</span> Stakes <span className="ml-2 text-gold">■</span>{" "}
          Payouts
        </p>
      </div>
      <Health />
    </div>
  );
}

function Health() {
  const fn = useServerFn(integrationHealth);
  const h = useQuery({ queryKey: ["integration-health"], queryFn: () => fn() });
  const dot = (ok: boolean) => (
    <span
      className={`inline-block size-2.5 rounded-full ${ok ? "bg-primary" : "bg-destructive"}`}
    />
  );
  if (!h.data) return null;
  const rows: [string, boolean, string][] = [
    [
      "Malipo (deposit & payout)",
      h.data.payments.apiKey && h.data.payments.webhookSecret,
      h.data.payments.apiKey ? "Funguo zipo" : "Funguo hazipo",
    ],
    [
      "Mechi live (API-Football)",
      h.data.football.apiKey,
      h.data.football.apiKey ? "Imeunganishwa" : "Inasubiri API key",
    ],
    ["Aviator provider", h.data.aviator.connected, h.data.aviator.reason],
  ];
  return (
    <div className="border-t pt-4 text-sm">
      <h2 className="mb-2 font-bold uppercase">Integration health</h2>
      {rows.map(([n, ok, d]) => (
        <p key={n} className="flex items-center gap-2 py-1">
          {dot(ok)} <b>{n}</b> <span className="text-muted-foreground">— {d}</span>
        </p>
      ))}
    </div>
  );
}
