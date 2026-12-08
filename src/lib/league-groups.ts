import type { MatchRow } from "@/lib/matches";

export function groupMatchesByLeague(rows: MatchRow[]) {
  const groups = new Map<string, { league: MatchRow["league"]; matches: MatchRow[] }>();
  for (const match of rows) {
    const group = groups.get(match.league.id);
    if (group) group.matches.push(match);
    else groups.set(match.league.id, { league: match.league, matches: [match] });
  }
  return [...groups.values()]
    .sort(
      (a, b) =>
        (a.league.country ?? "Kimataifa").localeCompare(b.league.country ?? "Kimataifa") ||
        a.league.name.localeCompare(b.league.name),
    )
    .map((group) => ({
      ...group,
      matches: [...group.matches].sort((a, b) => a.kickoff_at.localeCompare(b.kickoff_at)),
    }));
}

export function groupLeaguesByCountry(rows: MatchRow[]) {
  const countries = new Map<string, ReturnType<typeof groupMatchesByLeague>>();
  for (const group of groupMatchesByLeague(rows)) {
    const country = group.league.country || "Kimataifa";
    const leagues = countries.get(country);
    if (leagues) leagues.push(group);
    else countries.set(country, [group]);
  }
  return [...countries].map(([country, leagues]) => ({
    country,
    leagues,
    count: leagues.reduce((total, group) => total + group.matches.length, 0),
  }));
}
