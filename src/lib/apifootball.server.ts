import { apiEventSchema, mapApiEvent, liveMarkets, prematchMarkets } from "./apifootball";

async function request(action: string, params: Record<string, string> = {}) {
  const key = process.env["UDC_APIFOOTBALL_API_KEY"];
  const auth = process.env["LOVABLE_API_KEY"];
  if (!key || !auth) throw new Error("APIFootball haijaunganishwa");
  const url = new URL("https://connector-gateway.lovable.dev/udc_apifootball/");
  url.search = new URLSearchParams({ action, ...params }).toString();
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${auth}`, "X-Connection-Api-Key": key },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) {
    const body = await res.text();
    console.error(`APIFootball [${res.status}]: ${body}`);
    throw new Error(`APIFootball HTTP ${res.status}: ${body}`);
  }
  const data = (await res.json()) as unknown;
  if (data && typeof data === "object" && "error" in data) {
    const e = data as { error: unknown; message?: string };
    if (Number(e.error) === 404) return { empty: true, message: e.message ?? "Hakuna data" };
    throw new Error(`APIFootball: ${e.message ?? e.error}`);
  }
  return data;
}

export async function runApiFootballSync(opts: { fixtures: boolean }) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const today = new Date(Date.now() + 10800000).toISOString().slice(0, 10);
  const tomorrow = new Date(Date.now() + 10800000 + 86400000).toISOString().slice(0, 10);
  const { data: outstanding, error: pendingError } = await db
    .from("matches")
    .select("kickoff_at")
    .not("apifootball_id", "is", null)
    .in("status", ["upcoming", "live", "finished"])
    .gte("kickoff_at", new Date(Date.now() - 7 * 86400000).toISOString())
    .order("kickoff_at")
    .limit(1);
  if (pendingError) throw pendingError;
  const earliest = outstanding?.[0]?.kickoff_at;
  const from = earliest
    ? new Date(new Date(earliest).getTime() + 10800000).toISOString().slice(0, 10)
    : today;
  const params = {
    from: from < today ? from : today,
    to: opts.fixtures ? tomorrow : today,
    timezone: "Africa/Dar_es_Salaam",
  };
  let requests = 0;
  const warnings: string[] = [];
  const read = async (action: string, p: Record<string, string> = {}) => {
    requests++;
    return request(action, p);
  };
  const raw = await read("get_events", params);
  const events = Array.isArray(raw) ? raw.map((r) => mapApiEvent(apiEventSchema.parse(r))) : [];
  const byId = new Map(events.map((f) => [f.id, f]));
  const live = events.some((f) => f.status === "live")
    ? await read("get_live_odds_commnets")
    : null;
  if (live && typeof live === "object" && !Array.isArray(live) && !("empty" in live)) {
    for (const [id, feed] of Object.entries(live)) {
      const f = byId.get(id);
      if (!f || f.status !== "live" || !feed || typeof feed !== "object") continue;
      f.markets = liveMarkets((feed as Record<string, unknown>)["live_odds"] ?? []);
    }
  }
  if (opts.fixtures) {
    const odds = await read("get_odds", { from: today, to: tomorrow });
    const seen = new Set<string>();
    if (Array.isArray(odds))
      for (const row of odds) {
        const r = row as Record<string, unknown>;
        const id = String(r["match_id"]);
        const f = byId.get(id);
        if (!f || f.status !== "upcoming" || seen.has(id)) continue;
        f.markets = prematchMarkets(r);
        seen.add(id);
      }
    else if (odds && typeof odds === "object" && "message" in odds)
      warnings.push(String(odds.message));
  }
  const selected = events.filter((f) => opts.fixtures || f.status !== "upcoming");
  let upserted = 0,
    markets = 0,
    settled = 0,
    flagged = 0;
  for (let i = 0; i < selected.length; i += 100) {
    const { data, error } = await db.rpc("import_apifootball", {
      _fixtures: selected.slice(i, i + 100) as never,
    });
    if (error) throw error;
    const result = data as { fixtures: number; markets: number };
    upserted += result.fixtures;
    markets += result.markets;
    const finished = selected.slice(i, i + 100).filter((f) => f.status === "finished");
    if (finished.length) {
      const { data: summary, error: settlementError } = await db.rpc("settle_apifootball", {
        _fixtures: finished as never,
      });
      if (settlementError) throw settlementError;
      const counts = summary as { settled: number; flagged: number };
      settled += counts.settled;
      flagged += counts.flagged;
    }
  }
  const out = {
    upserted,
    updated: upserted,
    settled,
    flagged,
    odds: markets,
    requests,
    errors: [] as string[],
    warnings,
  };
  const { error } = await db.from("provider_sync_log").insert({
    provider: "apifootball-v3",
    job: opts.fixtures ? "fixtures+live+odds" : "live+odds",
    ok: true,
    requests,
    details: out as never,
  });
  if (error) throw error;
  return out;
}
