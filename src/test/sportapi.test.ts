import { expect, it } from "vitest";
import { parseSportFixtures, sportCalendarDates } from "@/lib/sportapi";
const now = Date.parse("2026-11-08T04:45:00Z");
const fixture = {
  id: 1,
  home_team: "Arsenal",
  away_team: "Leeds",
  league_name: "Premier League",
  kickoff_utc: "2026-11-08T15:00:00Z",
  status: "Scheduled",
  home_score: null,
  away_score: null,
};
it("does not invent odds for SportAPI fixtures", () => {
  const rows = parseSportFixtures({ success: true, data: [fixture] }, now);
  expect(rows).toHaveLength(1);
  expect(Object.keys(rows[0] ?? {})).not.toContain("odds");
  expect(rows[0]?.kickoff_utc).toBe("2026-11-08T15:00:00Z");
});
it("excludes expired scheduled and finished fixtures", () => {
  expect(
    parseSportFixtures(
      {
        success: true,
        data: [
          { ...fixture, kickoff_utc: "2026-11-07T23:30:00Z" },
          { ...fixture, id: 2, status: "FT" },
        ],
      },
      now,
    ),
  ).toEqual([]);
});
it("preserves live score and clock", () => {
  expect(
    parseSportFixtures(
      {
        success: true,
        data: [{ ...fixture, status: "LIVE", home_score: 2, away_score: 1, minute: "HT" }],
      },
      now,
    )[0],
  ).toMatchObject({ home_score: 2, away_score: 1, minute: "HT" });
});
it("uses the provider CET calendar rather than the Tanzania date", () => {
  expect(sportCalendarDates(Date.parse("2026-11-07T22:30:00Z"))).toEqual([
    "2026-11-07",
    "2026-11-08",
  ]);
});
