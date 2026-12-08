import { expect, it } from "vitest";
import { liveMatchPatch } from "@/lib/live-match";

it("publishes the admin match live with the supplied minute and goals", () => {
  expect(liveMatchPatch({ home_score: "2", away_score: "1", minute: "67" }, true)).toEqual({
    home_score: 2,
    away_score: 1,
    minute: 67,
    status: "live",
    published: true,
  });
});
it("score-only edits do not publish, finish or settle a match", () => {
  expect(liveMatchPatch({ home_score: "0", away_score: "0", minute: "95" }, false)).toEqual({
    home_score: 0,
    away_score: 0,
    minute: 95,
  });
});
it("rejects negative, fractional, empty and invalid minutes and goals", () => {
  for (const field of ["minute", "home_score", "away_score"])
    for (const value of ["-1", "1.5", "", "abc", "Infinity"]) {
      expect(() =>
        liveMatchPatch(
          { ...{ home_score: "0", away_score: "0", minute: "0" }, [field]: value },
          true,
        ),
      ).toThrow();
    }
});
