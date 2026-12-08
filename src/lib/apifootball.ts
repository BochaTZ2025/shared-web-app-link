import { z } from "zod";

const text = z.coerce.string();
export const apiEventSchema = z.object({
  match_id: text,
  league_id: text,
  league_name: text,
  country_name: text,
  match_date: text,
  match_time: text,
  match_status: text,
  match_live: text,
  match_hometeam_id: text,
  match_hometeam_name: text,
  match_awayteam_id: text,
  match_awayteam_name: text,
  match_hometeam_score: text,
  match_awayteam_score: text,
  match_hometeam_ft_score: text.optional(),
  match_awayteam_ft_score: text.optional(),
});
export type ApiEvent = z.infer<typeof apiEventSchema>;
export type ImportedMarket = {
  key: string;
  name: string;
  suspended: boolean;
  options: { label: string; price: number }[];
};
const score = (value: string) => (/^\d+$/.test(value) ? Number(value) : null);
export function mapApiEvent(f: ApiEvent) {
  const status = /finished|after et|after extra|after pen/i.test(f.match_status)
    ? "finished"
    : /cancel/i.test(f.match_status)
      ? "cancelled"
      : /postpon|abandon|suspend|awarded/i.test(f.match_status)
        ? "suspended"
        : f.match_live === "1"
          ? "live"
          : "upcoming";
  const kickoff = new Date(`${f.match_date}T${f.match_time}:00+03:00`);
  if (!Number.isFinite(kickoff.getTime())) throw new Error("Invalid provider kickoff");
  const regularHome = score(f.match_hometeam_ft_score ?? "");
  const regularAway = score(f.match_awayteam_ft_score ?? "");
  const regular =
    regularHome !== null && regularAway !== null
      ? { regular_home: regularHome, regular_away: regularAway }
      : f.match_status === "Finished"
        ? {
            regular_home: score(f.match_hometeam_score),
            regular_away: score(f.match_awayteam_score),
          }
        : { regular_home: null, regular_away: null };
  return {
    id: f.match_id,
    league_id: f.league_id,
    league_name: f.league_name,
    country_name: f.country_name,
    home_id: f.match_hometeam_id,
    home_name: f.match_hometeam_name,
    away_id: f.match_awayteam_id,
    away_name: f.match_awayteam_name,
    kickoff: kickoff.toISOString(),
    status,
    provider_status: f.match_status,
    minute: score(f.match_status.replace(/['’]/g, "")),
    home_score: score(f.match_hometeam_score),
    away_score: score(f.match_awayteam_score),
    ...regular,
    markets: [] as ImportedMarket[],
  };
}
const validPrice = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) && n >= 1.01 && n <= 999999.99 ? n : null;
};
export function liveMarkets(value: unknown): ImportedMarket[] {
  const rows = z
    .array(z.object({ odd_name: text, type: text, value: text, handicap: text, suspended: text }))
    .parse(value);
  const groups = new Map<string, ImportedMarket>();
  for (const row of rows) {
    const price = validPrice(row.value);
    if (price === null || !row.odd_name || !row.type) continue;
    const handicapMarket = row.odd_name.includes("Handicap") && ["Home", "Away"].includes(row.type);
    const canonical =
      handicapMarket && Number.isFinite(Number(row.handicap))
        ? String(Number(row.handicap) * (row.type === "Away" ? -1 : 1))
        : row.handicap;
    const line = canonical && Number(canonical) !== 0 ? canonical : "";
    const key = `live:${row.odd_name}:${line}`;
    const name =
      row.odd_name === "Fulltime Result" ? "1X2" : `${row.odd_name}${line ? ` (${line})` : ""}`;
    const label =
      row.odd_name === "Fulltime Result"
        ? (({ Home: "1", Draw: "X", Away: "2" } as Record<string, string>)[row.type] ?? row.type)
        : `${row.type}${row.handicap ? ` ${Number(row.handicap) === 0 ? "0" : row.handicap}` : ""}`;
    const group = groups.get(key) ?? { key, name, suspended: false, options: [] };
    group.suspended ||= row.suspended.toLowerCase() !== "no";
    if (!group.options.some((o) => o.label === label)) group.options.push({ label, price });
    groups.set(key, group);
  }
  return [...groups.values()];
}
export function prematchMarkets(row: Record<string, unknown>): ImportedMarket[] {
  const groups = new Map<string, ImportedMarket>();
  for (const [field, value] of Object.entries(row)) {
    const price = validPrice(value);
    if (price === null) continue;
    let name = "";
    let label = "";
    const standard: Record<string, [string, string]> = {
      odd_1: ["1X2", "1"],
      odd_x: ["1X2", "X"],
      odd_2: ["1X2", "2"],
      odd_1x: ["Double Chance", "1X"],
      odd_x2: ["Double Chance", "X2"],
      odd_12: ["Double Chance", "12"],
      bts_yes: ["Both Teams To Score", "Yes"],
      bts_no: ["Both Teams To Score", "No"],
    };
    const pair = standard[field];
    const total = /^([ou])\+([\d.]+)$/.exec(field);
    const handicap = /^ah([+-]?[\d.]+)_([12])$/.exec(field);
    if (pair) [name, label] = pair;
    else if (total) {
      name = `Over/Under ${total[2]}`;
      label = `${total[1] === "o" ? "Over" : "Under"} ${total[2]}`;
    } else if (handicap) {
      name = `Asian Handicap (${handicap[1]})`;
      label = `${handicap[2] === "1" ? "Home" : "Away"} ${handicap[1]}`;
    } else continue;
    const key = `prematch:${name}`;
    const group = groups.get(key) ?? { key, name, suspended: false, options: [] };
    group.options.push({ label, price });
    groups.set(key, group);
  }
  return [...groups.values()];
}
