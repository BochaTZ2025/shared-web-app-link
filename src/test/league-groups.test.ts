import { describe, expect, it } from "vitest";
import type { MatchRow } from "@/lib/matches";
import { groupMatchesByLeague, groupLeaguesByCountry } from "@/lib/league-groups";

function match(id: string, leagueId: string, country: string | null, kickoff: string): MatchRow {
  return {
    id,
    kickoff_at: kickoff,
    status: "upcoming",
    featured: false,
    published: true,
    home_score: null,
    away_score: null,
    minute: null,
    league: {
      id: leagueId,
      name: "Premier League",
      country,
      sport: { id: "football", name: "Football", slug: "football", icon: null },
    },
    home: { id: "home", name: "Home" },
    away: { id: "away", name: "Away" },
    markets: [
      {
        id: "market",
        name: "1X2",
        status: "open",
        sort: 0,
        odds: [{ id: "odd", label: "1", price: 6.93, sort: 0, result: "pending" }],
      },
    ],
  };
}

describe("shared country and league grouping", () => {
  it("keeps equal league names in different countries separate by ID", () => {
    const countries = groupLeaguesByCountry([
      match("a", "tz", "Tanzania", "2026-10-30T12:00:00Z"),
      match("b", "en", "England", "2026-10-30T12:00:00Z"),
      match("c", "tz", "Tanzania", "2026-10-31T12:00:00Z"),
    ]);
    expect(
      countries.map((country) => [country.country, country.count, country.leagues[0]?.league.id]),
    ).toEqual([
      ["England", 1, "en"],
      ["Tanzania", 2, "tz"],
    ]);
  });
  it("sorts fixtures by scheduled kickoff without changing their prices or dates", () => {
    const early = match("early", "tz", "Tanzania", "2026-10-30T12:00:00Z");
    const late = match("late", "tz", "Tanzania", "2026-10-31T12:00:00Z");
    const group = groupMatchesByLeague([late, early])[0];
    expect(group?.matches.map((m) => [m.id, m.kickoff_at, m.markets[0]?.odds[0]?.price])).toEqual([
      ["early", "2026-10-30T12:00:00Z", 6.93],
      ["late", "2026-10-31T12:00:00Z", 6.93],
    ]);
    expect(group?.matches[0]).toBe(early);
  });
  it("groups a missing country under Kimataifa", () => {
    expect(
      groupLeaguesByCountry([match("a", "international", null, "2026-10-30T12:00:00Z")])[0]
        ?.country,
    ).toBe("Kimataifa");
  });
});
