import type { MatchRow } from "./matches";

export function homeMatchRows(
  rows: MatchRow[],
  status: "live" | "upcoming",
  sport: string,
  league: string | null = null,
) {
  return rows.filter(
    (match) =>
      match.status === status &&
      match.league.sport.slug === sport &&
      (!league || match.league.id === league),
  );
}
