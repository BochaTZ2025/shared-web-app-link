import { seo } from "@/lib/seo";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Fragment, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PageTitle } from "@/components/site/RequireAuth";
import { BetStatus } from "@/components/site/BetStatus";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ChevronDown, ChevronUp } from "lucide-react";
import { errMsg, ticketTime } from "@/lib/format";
import { tsh } from "@/lib/settings-payout";

export const Route = createFileRoute("/admin/bets")({
  head: () => ({
    meta: [
      ...seo("Admin bets", "Review WinPari wagers and payouts.").meta,
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminBets,
});

function AdminBets() {
  const [status, setStatus] = useState("all");
  const [code, setCode] = useState("");
  const [page, setPage] = useState(0);
  const [expanded, setExpanded] = useState<string | null>(null);
  const bets = useQuery({
    queryKey: ["admin-bets", status, code, page],
    refetchInterval: 15000,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      let r = supabase
        .from("bets")
        .select(
          "id, bet_code, user_id, status, stake, total_odds, legs_count, final_payout, payout, win_bonus, tax, placed_at",
          { count: "exact" },
        )
        .order("placed_at", { ascending: false })
        .order("id")
        .range(page * 50, page * 50 + 49);
      if (status !== "all") r = r.eq("status", status as "won");
      if (code.trim()) r = r.ilike("bet_code", `%${code.trim()}%`);
      const { data, error, count } = await r;
      if (error) throw error;
      const ids = [...new Set((data ?? []).map((b) => b.user_id))];
      const profiles = ids.length
        ? await supabase.from("profiles").select("id, phone, full_name").in("id", ids)
        : { data: [], error: null };
      if (profiles.error) throw profiles.error;
      return {
        rows: (data ?? []).map((b) => ({
          ...b,
          customer: profiles.data?.find((p) => p.id === b.user_id),
        })),
        count: count ?? 0,
      };
    },
  });
  const issues = useQuery({
    queryKey: ["admin-settle-issues"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("markets")
        .select("id, name, status, matches!inner(id, status, kickoff_at, home_score, away_score)")
        .neq("status", "settled")
        .in("matches.status", ["finished", "cancelled"])
        .limit(100);
      if (error) throw error;
      return data;
    },
  });
  const totals = (bets.data?.rows ?? []).reduce(
    (a, b) => ({ stake: a.stake + Number(b.stake), paid: a.paid + Number(b.payout) }),
    { stake: 0, paid: 0 },
  );
  return (
    <div className="space-y-4">
      <PageTitle title="Mikeka ya wateja" />
      <div className="grid gap-2 sm:grid-cols-3">
        <Stat l="Mikeka yote" v={String(bets.data?.count ?? 0)} />
        <Stat l="Total stakes" v={`TSH ${tsh(totals.stake)}`} />
        <Stat l="Total paid out" v={`TSH ${tsh(totals.paid)}`} />
      </div>
      <div className="rounded-xl border bg-card p-3">
        <h2 className="mb-2 text-lg font-bold">
          Pending settlements / errors ({issues.data?.length ?? 0})
        </h2>
        {!issues.data?.length ? (
          <p className="text-sm text-muted-foreground">
            Hakuna. Masoko yote ya mechi zilizoisha yamelipwa.
          </p>
        ) : (
          <ul className="divide-y text-sm">
            {issues.data.map((m) => (
              <li key={m.id} className="flex justify-between py-1.5">
                <span>
                  {m.name} · mechi imeisha {m.matches.home_score ?? "?"}-
                  {m.matches.away_score ?? "?"}
                </span>
                <Link to="/admin/matches" className="font-semibold text-primary underline">
                  Settle
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {["all", "pending", "won", "lost", "void"].map((s) => (
          <Button
            key={s}
            onClick={() => {
              setStatus(s);
              setPage(0);
            }}
            variant={status === s ? "default" : "outline"}
            size="sm"
          >
            {s === "all" ? "Yote" : s}
          </Button>
        ))}
        <Input
          className="max-w-48"
          placeholder="Bet ID"
          aria-label="Tafuta mkeka"
          value={code}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase());
            setPage(0);
          }}
        />
      </div>
      {bets.isLoading && <p className="text-muted-foreground">Inapakia mikeka…</p>}
      {bets.error && (
        <p role="alert" className="text-destructive">
          {errMsg(bets.error)}
        </p>
      )}
      {bets.data?.count === 0 && (
        <p className="text-muted-foreground">Hakuna mikeka iliyopatikana.</p>
      )}
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs uppercase">
            <tr>
              {[
                "Bet ID",
                "Mteja",
                "Date (EAT)",
                "Legs",
                "Odds",
                "Stake",
                "Bonus",
                "Tax",
                "Payout",
                "Status",
                "",
              ].map((h) => (
                <th key={h} className="px-3 py-2">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {bets.data?.rows.map((b) => (
              <Fragment key={b.id}>
                <tr key={b.id}>
                  <td className="px-3 py-2 font-mono">
                    <Button
                      variant="link"
                      size="sm"
                      onClick={() => setExpanded(expanded === b.id ? null : b.id)}
                    >
                      {b.bet_code ?? b.id.slice(0, 8)}
                    </Button>
                  </td>
                  <td className="px-3 py-2">
                    <p className="whitespace-nowrap">{b.customer?.phone ?? "—"}</p>
                    {b.customer?.full_name && (
                      <p className="text-xs text-muted-foreground">{b.customer.full_name}</p>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">{ticketTime(b.placed_at)}</td>
                  <td className="px-3 py-2">{b.legs_count}</td>
                  <td className="px-3 py-2">{Number(b.total_odds).toFixed(2)}</td>
                  <td className="px-3 py-2">{tsh(b.stake)}</td>
                  <td className="px-3 py-2">{tsh(b.win_bonus)}</td>
                  <td className="px-3 py-2">{tsh(b.tax)}</td>
                  <td className="px-3 py-2 font-bold">
                    {tsh(b.status === "pending" ? b.final_payout : b.payout)}
                  </td>
                  <td className="px-3 py-2">
                    <BetStatus status={b.status} />
                  </td>
                  <td className="px-3 py-2">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Chaguo za ${b.bet_code ?? b.id}`}
                      aria-expanded={expanded === b.id}
                      onClick={() => setExpanded(expanded === b.id ? null : b.id)}
                    >
                      {expanded === b.id ? <ChevronUp /> : <ChevronDown />}
                    </Button>
                  </td>
                </tr>
                {expanded === b.id && (
                  <tr>
                    <td colSpan={11} className="bg-muted/30 px-4 py-3">
                      <TicketSelections betId={b.id} />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between gap-2">
        <Button variant="outline" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
          Nyuma
        </Button>
        <span className="text-sm">
          Ukurasa {page + 1} / {Math.max(1, Math.ceil((bets.data?.count ?? 0) / 50))}
        </span>
        <Button
          variant="outline"
          disabled={!bets.data || (page + 1) * 50 >= bets.data.count}
          onClick={() => setPage((p) => p + 1)}
        >
          Mbele
        </Button>
      </div>
    </div>
  );
}
function TicketSelections({ betId }: { betId: string }) {
  const q = useQuery({
    queryKey: ["admin-ticket-selections", betId],
    refetchInterval: 15000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("bet_legs")
        .select("id, match_label, market_name, selection_label, price, result")
        .eq("bet_id", betId)
        .order("id");
      if (error) throw error;
      return data;
    },
  });
  if (q.isLoading) return <p>Inapakia chaguo…</p>;
  if (q.error)
    return (
      <p role="alert" className="text-destructive">
        {errMsg(q.error)}
      </p>
    );
  if (!q.data?.length) return <p>Hakuna chaguo zilizopatikana.</p>;
  return (
    <ul className="divide-y">
      {q.data.map((l) => (
        <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div>
            <p className="font-semibold">{l.match_label}</p>
            <p className="text-xs text-muted-foreground">
              {l.market_name} · {l.selection_label} @{Number(l.price).toFixed(2)}
            </p>
          </div>
          <BetStatus status={l.result} />
        </li>
      ))}
    </ul>
  );
}
function Stat({ l, v }: { l: string; v: string }) {
  return (
    <div className="rounded-xl border bg-card p-3">
      <p className="text-xs text-muted-foreground">{l}</p>
      <p className="text-xl font-bold">{v}</p>
    </div>
  );
}
