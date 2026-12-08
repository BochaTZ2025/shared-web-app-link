import { supabase } from "@/integrations/supabase/client";

export type Odd = { id: string; label: string; price: number; sort: number; result: string };
export type Market = { id: string; name: string; status: string; sort: number; odds: Odd[] };
export type MatchRow = {
  id: string;
  kickoff_at: string;
  status: "upcoming" | "live" | "suspended" | "finished" | "cancelled";
  featured: boolean;
  published: boolean;
  home_score: number | null;
  away_score: number | null;
  minute: number | null;
  provider_status?: string | null;
  league: {
    id: string;
    name: string;
    country: string | null;
    sport: { id: string; name: string; slug: string; icon: string | null };
  };
  home: { id: string; name: string };
  away: { id: string; name: string };
  markets: Market[];
};

export const ADMIN_MATCH_SELECT =
  "id, kickoff_at, status, featured, published, home_score, away_score, minute, league:leagues!inner(id,name,country,sport:sports!inner(id,name,slug,icon)), home:teams!matches_home_team_id_fkey(id,name), away:teams!matches_away_team_id_fkey(id,name), markets(id,name,status,sort,odds(id,label,price,sort,result))";

export const MATCH_SELECT =
  "id, kickoff_at, status, featured, published, home_score, away_score, minute, provider_status, league:leagues!inner(id,name,country,sport:sports!inner(id,name,slug,icon)), home:teams!matches_home_team_id_fkey(id,name), away:teams!matches_away_team_id_fkey(id,name), markets!inner(id,name,status,sort,odds!inner(id,label,price,sort,result))";

export type MatchFilter = {
  sport?: string;
  league?: string;
  status?: "live" | "upcoming" | "finished";
  search?: string;
  limit?: number;
};

export const LIVE_VISIBILITY_MINUTES = 180;
const TERMINAL_PROVIDER_STATUSES = new Set([
  "finished",
  "after et",
  "after pen.",
  "cancelled",
  "canc.",
  "aban.",
  "abandoned",
  "postponed",
  "postp.",
  "interrupted",
  "int.",
  "awarded",
  "walkover",
]);

/** Controls customer visibility only; settlement still requires a verified provider result. */
export function isVisibleLiveMatch(
  match: Pick<MatchRow, "status" | "kickoff_at" | "provider_status">,
  now = Date.now(),
) {
  if (match.status !== "live") return true;
  if (TERMINAL_PROVIDER_STATUSES.has(match.provider_status?.trim().toLowerCase() ?? ""))
    return false;
  const kickoff = new Date(match.kickoff_at).getTime();
  return Number.isFinite(kickoff) && kickoff > now - LIVE_VISIBILITY_MINUTES * 60_000;
}

export async function fetchMatches(f: MatchFilter = {}): Promise<MatchRow[]> {
  const now = new Date().toISOString();
  const liveCutoff = new Date(Date.now() - LIVE_VISIBILITY_MINUTES * 60_000).toISOString();
  const pageSize = 250;
  let rows: MatchRow[] = [];
  for (let offset = 0; ; offset += pageSize) {
    let q = supabase
      .from("matches")
      .select(MATCH_SELECT)
      .eq("published", true)
      .order("kickoff_at", { ascending: true })
      .order("id", { ascending: true });
    if (f.status) q = q.eq("status", f.status);
    else q = q.in("status", ["live", "upcoming"]);
    // Filter stale fixtures before pagination so they cannot consume customer-visible slots.
    if (f.status === "upcoming") q = q.gt("kickoff_at", now);
    else if (f.status === "live") q = q.gt("kickoff_at", liveCutoff);
    else if (!f.status)
      q = q.or(
        `and(status.eq.live,kickoff_at.gt.${liveCutoff}),and(status.eq.upcoming,kickoff_at.gt.${now})`,
      );
    if (f.sport) q = q.eq("league.sport.slug", f.sport);
    if (f.league) q = q.eq("league_id", f.league);
    const take = f.limit === undefined ? pageSize : Math.min(pageSize, f.limit - offset);
    if (take <= 0) break;
    q = q.range(offset, offset + take - 1);
    const { data, error } = await q;
    if (error) throw error;
    const page = (data ?? []) as unknown as MatchRow[];
    rows.push(...page);
    if (page.length < take || (f.limit !== undefined && rows.length >= f.limit)) break;
  }
  // Recheck elapsed time after the request; never infer settlement from this display filter.
  const receivedAt = Date.now();
  rows = rows.filter((m) =>
    m.status === "upcoming"
      ? new Date(m.kickoff_at).getTime() > receivedAt
      : m.status === "live"
        ? isVisibleLiveMatch(m, receivedAt)
        : true,
  );
  rows = rows.map((m) => ({
    ...m,
    markets: [...m.markets]
      .sort((a, b) => a.sort - b.sort)
      .map((k) => ({ ...k, odds: [...k.odds].sort((a, b) => a.sort - b.sort) })),
  }));
  // Customers only see fixtures that carry real priced markets.
  rows = rows.filter((m) => m.markets.some((k) => k.odds.some((o) => o.price > 1)));
  if (f.search) {
    const s = f.search.toLowerCase();
    rows = rows.filter((m) =>
      [m.home.name, m.away.name, m.league.name, m.league.country ?? ""].some((x) =>
        x.toLowerCase().includes(s),
      ),
    );
  }
  return rows;
}

export const matchesQuery = (f: MatchFilter = {}) => ({
  queryKey: ["matches", f],
  queryFn: () => fetchMatches(f),
  staleTime: 10_000,
  refetchInterval: 15_000,
  refetchIntervalInBackground: true,
  refetchOnWindowFocus: true,
});
