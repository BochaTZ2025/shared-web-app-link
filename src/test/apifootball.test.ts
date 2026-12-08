import { expect, it } from "vitest";
import { liveMarkets, prematchMarkets, mapApiEvent, apiEventSchema } from "@/lib/apifootball";
it("preserves real live prices and honours suspended markets", () => {
  const m = liveMarkets([
    { odd_name: "Fulltime Result", type: "Home", value: "2.625", handicap: "", suspended: "No" },
    { odd_name: "Fulltime Result", type: "Away", value: "1.425", handicap: "", suspended: "Yes" },
  ]);
  expect(m[0]?.options).toEqual([
    { label: "1", price: 2.625 },
    { label: "2", price: 1.425 },
  ]);
  expect(m[0]?.suspended).toBe(true);
});
it("never invents unavailable prematch prices", () => {
  expect(prematchMarkets({ odd_1: "", odd_2: "0", odd_x: "3.20" })).toEqual([
    { key: "prematch:1X2", name: "1X2", suspended: false, options: [{ label: "X", price: 3.2 }] },
  ]);
});
it("keeps live total lines separate", () => {
  const m = liveMarkets(
    [2.5, 3.5].map((handicap) => ({
      odd_name: "Match Goals",
      type: "Over",
      value: "1.80",
      handicap: String(handicap),
      suspended: "No",
    })),
  );
  expect(m.map((x) => x.key)).toEqual(["live:Match Goals:2.5", "live:Match Goals:3.5"]);
});
it("pairs opposing Asian handicap selections without combining different lines", () => {
  const m = liveMarkets([
    { odd_name: "Asian Handicap", type: "Home", value: "1.425", handicap: "0.25", suspended: "No" },
    {
      odd_name: "Asian Handicap",
      type: "Away",
      value: "2.625",
      handicap: "-0.25",
      suspended: "No",
    },
  ]);
  expect(m).toHaveLength(1);
  expect(m[0]?.options.map((o) => o.label)).toEqual(["Home 0.25", "Away -0.25"]);
});
it("uses Tanzania kickoff and live score without converting blanks to zero", () => {
  expect(
    mapApiEvent({
      match_id: "12",
      league_id: "1",
      league_name: "League",
      country_name: "TZ",
      match_date: "2026-11-04",
      match_time: "18:00",
      match_status: "45",
      match_live: "1",
      match_hometeam_id: "1",
      match_hometeam_name: "Home",
      match_awayteam_id: "2",
      match_awayteam_name: "Away",
      match_hometeam_score: "",
      match_awayteam_score: "2",
    }),
  ).toMatchObject({
    kickoff: "2026-11-04T15:00:00.000Z",
    status: "live",
    home_score: null,
    away_score: 2,
    minute: 45,
  });
});
const event = {
  match_id: "90",
  league_id: "1",
  league_name: "League",
  country_name: "TZ",
  match_date: "2026-11-15",
  match_time: "18:00",
  match_status: "After ET",
  match_live: "0",
  match_hometeam_id: "1",
  match_hometeam_name: "Home",
  match_awayteam_id: "2",
  match_awayteam_name: "Away",
  match_hometeam_score: "3",
  match_awayteam_score: "2",
};
it("settles the 90-minute score rather than extra-time or penalty aggregate", () => {
  expect(
    mapApiEvent(
      apiEventSchema.parse({
        ...event,
        match_hometeam_ft_score: "1",
        match_awayteam_ft_score: "1",
      }),
    ),
  ).toMatchObject({
    status: "finished",
    regular_home: 1,
    regular_away: 1,
    home_score: 3,
    away_score: 2,
  });
});
it("does not infer a regular-time result from extra-time score when fulltime fields are missing", () => {
  expect(mapApiEvent(event)).toMatchObject({ regular_home: null, regular_away: null });
});
it("keeps a minute-90 event live until the provider confirms the final whistle", () => {
  expect(mapApiEvent({ ...event, match_status: "90'", match_live: "1" })).toMatchObject({
    status: "live",
    minute: 90,
  });
});
it("uses the finished score as a regular-time fallback only for Finished", () => {
  expect(mapApiEvent({ ...event, match_status: "Finished" })).toMatchObject({
    regular_home: 3,
    regular_away: 2,
  });
});
