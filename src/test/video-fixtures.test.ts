import { expect, it } from "vitest";
import { topLeagueVideoFixtures, videoFixtureDraft } from "@/lib/video-fixtures";
import { validateFixtureBatch } from "@/lib/fixture-entry";
it("preserves supplied Germany prices and Tanzania kickoff", () => {
  const row = topLeagueVideoFixtures.find((f) => f.home === "Freiburg");
  if (!row) throw new Error("Missing supplied fixture");
  expect(
    validateFixtureBatch([videoFixtureDraft(row)], false, Date.parse("2026-11-08T05:03:00Z"))[0],
  ).toEqual({
    home: "Freiburg",
    away: "Union Berlin",
    kickoff: "2026-11-08T16:30:00.000Z",
    p1: 1.52,
    px: 5,
    p2: 6.55,
  });
});
it("preserves the supplied Manchester United prices", () => {
  const row = topLeagueVideoFixtures.find((f) => f.home === "Man Utd");
  expect(row).toMatchObject({ p1: "2.24", px: "3.84", p2: "3.19", kickoff: "2026-11-08T19:30" });
});
