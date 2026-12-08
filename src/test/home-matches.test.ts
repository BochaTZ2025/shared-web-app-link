import { expect, it } from "vitest";
import { homeMatchRows } from "@/lib/home-matches";
import type { MatchRow } from "@/lib/matches";

it("shows all supplied upcoming matches on the public homepage instead of only twelve", () => {
  const fixtures = Array.from({ length: 20 }, (_, i) => ({
    id: `video-${i}`,
    status: "upcoming",
    league: { id: "league", sport: { slug: "football" } },
  })) as MatchRow[];
  const rows = homeMatchRows(fixtures, "upcoming", "football");
  expect(rows).toHaveLength(20);
  expect(rows[19]?.id).toBe("video-19");
});
