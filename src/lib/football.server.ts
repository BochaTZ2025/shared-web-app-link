// Server-only API-Football sync: fixtures, live scores, odds, verified results and settlement.
const BASE = "https://v3.football.api-sports.io";

// Leagues we import (API-Football ids). Keeps request usage within plan limits.
export const LEAGUES = new Set([
  39, 140, 135, 78, 61, 2, 3, 848, 1, 4, 5, 6, 12, 20, 29, 567, 233, 288, 200, 40, 94, 88,
]);

const LIVE = ["1H", "HT", "2H", "ET", "BT", "P", "LIVE", "INT"];
const FINISHED = ["FT", "AET", "PEN"];
const VOID = ["CANC", "AWD", "WO"];
const REVIEW = ["ABD"];
const POSTPONED = ["PST", "SUSP", "TBD"];

type Fx = {
  fixture: { id: number; date: string; status: { short: string; elapsed: number | null } };
  league: { id: number; name: string; country: string };
  teams: { home: { id: number; name: string }; away: { id: number; name: string } };
  goals: { home: number | null; away: number | null };
  score: { fulltime: { home: number | null; away: number | null } };
};

export function mapStatus(
  short: string,
): "upcoming" | "live" | "finished" | "suspended" | "cancelled" {
  if (LIVE.includes(short)) return "live";
  if (FINISHED.includes(short)) return "finished";
  if (VOID.includes(short) || REVIEW.includes(short)) return "cancelled";
  if (POSTPONED.includes(short)) return "suspended";
  return "upcoming";
}

/** Score used for settlement: regular time (90 min) per standard market rules — excludes extra time and penalties. */
export function settlementScore(
  f: Pick<Fx, "fixture" | "score">,
): { home: number; away: number } | null {
  if (!FINISHED.includes(f.fixture.status.short)) return null;
  const ft = f.score.fulltime;
  if (ft.home == null || ft.away == null) return null;
  return { home: ft.home, away: ft.away };
}

async function api(path: string, key: string, counter: { n: number }) {
  counter.n++;
  const res = await fetch(BASE + path, {
    headers: { "x-apisports-key": key },
    signal: AbortSignal.timeout(20000),
  });
  const j = (await res.json().catch(() => null)) as {
    response?: unknown[];
    errors?: unknown;
    paging?: { current: number; total: number };
  } | null;
  const errs =
    j?.errors &&
    (Array.isArray(j.errors) ? j.errors.length : Object.keys(j.errors as object).length);
  if (!res.ok || !j || errs)
    throw new Error(`API-Football ${path}: ${res.status} ${JSON.stringify(j?.errors ?? "")}`);
  return j;
}

export async function runFootballSync(opts: { fixtures: boolean }) {
  if (process.env["UDC_APIFOOTBALL_API_KEY"]) {
    const { runApiFootballSync } = await import("./apifootball.server");
    return runApiFootballSync(opts);
  }
  const key = process.env["API_FOOTBALL_KEY"];
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const counter = { n: 0 };
  const out = { upserted: 0, updated: 0, settled: 0, flagged: 0, odds: 0, errors: [] as string[] };
  if (!key) throw new Error("API_FOOTBALL_KEY missing");

  const { data: sport } = await db.from("sports").select("id").eq("slug", "football").single();
  if (!sport) throw new Error("Football sport missing");

  const ensureLeague = async (l: Fx["league"]) => {
    const { data } = await db
      .from("leagues")
      .upsert(
        { external_id: l.id, name: l.name, country: l.country, sport_id: sport.id },
        { onConflict: "external_id" },
      )
      .select("id")
      .single();
    return data!.id;
  };
  const ensureTeam = async (t: { id: number; name: string }) => {
    const { data } = await db
      .from("teams")
      .upsert(
        { external_id: t.id, name: t.name, sport_id: sport.id },
        { onConflict: "external_id" },
      )
      .select("id")
      .single();
    return data!.id;
  };

  const apply = async (f: Fx, create: boolean) => {
    const status = mapStatus(f.fixture.status.short);
    const { data: m } = await db
      .from("matches")
      .select("id,status,home_score,away_score")
      .eq("external_id", f.fixture.id)
      .maybeSingle();
    let id = m?.id;
    if (!m) {
      if (!create) return;
      const [league_id, home_team_id, away_team_id] = await Promise.all([
        ensureLeague(f.league),
        ensureTeam(f.teams.home),
        ensureTeam(f.teams.away),
      ]);
      const { data: ins } = await db
        .from("matches")
        .insert({
          external_id: f.fixture.id,
          league_id,
          home_team_id,
          away_team_id,
          kickoff_at: f.fixture.date,
          status: status === "finished" ? "upcoming" : status,
          published: true,
          provider_status: f.fixture.status.short,
          home_score: f.goals.home,
          away_score: f.goals.away,
          minute: f.fixture.status.elapsed,
          last_synced_at: new Date().toISOString(),
        })
        .select("id")
        .single();
      id = ins?.id;
      out.upserted++;
      if (status !== "finished") return;
    }
    if (!id) return;
    const prevFinished = m?.status === "finished";
    const base = {
      provider_status: f.fixture.status.short,
      minute: f.fixture.status.elapsed,
      last_synced_at: new Date().toISOString(),
      kickoff_at: f.fixture.date,
    };

    if (status === "finished") {
      const sc = settlementScore(f);
      if (!sc) {
        await db
          .from("matches")
          .update({ ...base, review_flag: "finished_without_verified_score" })
          .eq("id", id);
        out.flagged++;
        return;
      }
      if (prevFinished) {
        if (m!.home_score !== sc.home || m!.away_score !== sc.away) {
          await db
            .from("matches")
            .update({
              ...base,
              review_flag: `score_correction ${m!.home_score}-${m!.away_score} → ${sc.home}-${sc.away}`,
            })
            .eq("id", id);
          out.flagged++;
        }
        return;
      }
      await db
        .from("matches")
        .update({ ...base, review_flag: null })
        .eq("id", id);
      const { data: n, error } = await db.rpc("settle_match", {
        _match_id: id,
        _home: sc.home,
        _away: sc.away,
      });
      if (error) {
        out.errors.push(`settle ${f.fixture.id}: ${error.message}`);
        await db
          .from("matches")
          .update({ review_flag: "settlement_error: " + error.message.slice(0, 120) })
          .eq("id", id);
      } else out.settled += Number(n ?? 0);
      return;
    }
    if (prevFinished) return;
    if (REVIEW.includes(f.fixture.status.short)) {
      await db
        .from("matches")
        .update({
          ...base,
          status: "suspended",
          review_flag: "abandoned — needs manual settlement",
        })
        .eq("id", id);
      await db
        .from("markets")
        .update({ status: "suspended" })
        .eq("match_id", id)
        .eq("status", "open");
      out.flagged++;
      return;
    }
    if (status === "cancelled") {
      await db.from("matches").update(base).eq("id", id);
      await db.rpc("void_match", {
        _match_id: id,
        _note: `Provider status ${f.fixture.status.short}`,
      });
      out.updated++;
      return;
    }
    if (status === "suspended")
      await db
        .from("markets")
        .update({ status: "suspended" })
        .eq("match_id", id)
        .eq("status", "open");
    await db
      .from("matches")
      .update({
        ...base,
        status,
        home_score: f.goals.home,
        away_score: f.goals.away,
        review_flag: status === "suspended" ? `postponed (${f.fixture.status.short})` : null,
      })
      .eq("id", id);
    out.updated++;
  };

  try {
    if (opts.fixtures) {
      for (const offset of [0, 1]) {
        const day = new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
        const j = await api(`/fixtures?date=${day}&timezone=Africa/Dar_es_Salaam`, key, counter);
        for (const f of j.response as Fx[])
          if (LEAGUES.has(f.league.id)) {
            try {
              await apply(f, true);
            } catch (e) {
              out.errors.push(String(e));
            }
          }
      }
      out.odds = await syncOdds(db, key, counter);
    }
    const live = await api(`/fixtures?live=all`, key, counter);
    const liveIds = new Set<number>();
    for (const f of live.response as Fx[]) {
      liveIds.add(f.fixture.id);
      try {
        await apply(f, LEAGUES.has(f.league.id));
      } catch (e) {
        out.errors.push(String(e));
      }
    }

    // Matches we think are live/started but provider no longer lists as live: fetch their verified state.
    const { data: stale } = await db
      .from("matches")
      .select("external_id")
      .not("external_id", "is", null)
      .in("status", ["live", "upcoming", "suspended"])
      .lt("kickoff_at", new Date().toISOString())
      .limit(60);
    const ids = (stale ?? []).map((x) => x.external_id as number).filter((x) => !liveIds.has(x));
    for (let i = 0; i < ids.length; i += 20) {
      const j = await api(`/fixtures?ids=${ids.slice(i, i + 20).join("-")}`, key, counter);
      for (const f of j.response as Fx[]) {
        try {
          await apply(f, false);
        } catch (e) {
          out.errors.push(String(e));
        }
      }
    }
  } catch (e) {
    out.errors.push(String(e));
  }
  await db.from("provider_sync_log").insert({
    provider: "api-football",
    job: opts.fixtures ? "fixtures+live" : "live",
    ok: out.errors.length === 0,
    requests: counter.n,
    details: out as never,
  });
  return { ...out, requests: counter.n };
}

type OddsResp = {
  fixture: { id: number };
  update: string;
  bookmakers: { bets: { id: number; name: string; values: { value: string; odd: string }[] }[] }[];
};

async function syncOdds(db: any, key: string, counter: { n: number }) {
  const { data: ms } = await db
    .from("matches")
    .select("id,external_id")
    .eq("status", "upcoming")
    .not("external_id", "is", null)
    .gt("kickoff_at", new Date().toISOString());
  const byExt = new Map<number, string>(
    (ms ?? []).map((m: { id: string; external_id: number }) => [m.external_id, m.id]),
  );
  if (!byExt.size) return 0;
  let count = 0;
  const day = new Date().toISOString().slice(0, 10);
  for (let page = 1; page <= 3; page++) {
    const j = await api(
      `/odds?date=${day}&bookmaker=8&timezone=Africa/Dar_es_Salaam&page=${page}`,
      key,
      counter,
    );
    for (const o of j.response as OddsResp[]) {
      const mid = byExt.get(o.fixture.id);
      if (!mid) continue;
      const bets = o.bookmakers[0]?.bets ?? [];
      const defs: [number, string, (v: string) => string | null][] = [
        [
          1,
          "1X2",
          (v) => (({ Home: "1", Draw: "X", Away: "2" }) as Record<string, string>)[v] ?? null,
        ],
        [5, "Over/Under 2.5", (v) => (v === "Over 2.5" || v === "Under 2.5" ? v : null)],
        [8, "Both Teams To Score", (v) => (v === "Yes" || v === "No" ? v : null)],
      ];
      // Every other market the provider actually supplies (Double Chance, Correct Score, HT/FT, handicaps, corners, cards…),
      // imported with the provider's own names and prices. These are settled by admin, not auto-settled.
      for (const b of bets)
        if (b.id !== 1 && b.id !== 8 && b.values.length)
          defs.push([b.id, b.name, (v) => v || null]);
      for (const [betId, name, map] of defs) {
        const b = bets.find((x) => x.id === betId);
        if (!b) continue;
        const vals = b.values
          .map((v) => ({ label: map(v.value), price: Number(v.odd) }))
          .filter((v) => v.label && v.price > 1);
        if (!vals.length) continue;
        let { data: mk } = await db
          .from("markets")
          .select("id,status")
          .eq("match_id", mid)
          .eq("name", name)
          .maybeSingle();
        if (!mk)
          ({ data: mk } = await db
            .from("markets")
            .insert({ match_id: mid, name, status: "open", sort: betId })
            .select("id,status")
            .single());
        if (!mk || mk.status === "settled") continue;
        for (const [i, v] of vals.entries()) {
          const { data: ex } = await db
            .from("odds")
            .select("id")
            .eq("market_id", mk.id)
            .eq("label", v.label)
            .maybeSingle();
          if (ex)
            await db
              .from("odds")
              .update({ price: v.price, updated_at: new Date().toISOString() })
              .eq("id", ex.id);
          else
            await db
              .from("odds")
              .insert({ market_id: mk.id, label: v.label, price: v.price, sort: i });
        }
        await db.from("markets").update({ odds_updated_at: o.update }).eq("id", mk.id);
        count++;
      }
    }
    if (!j.paging || j.paging.current >= j.paging.total) break;
  }
  return count;
}
