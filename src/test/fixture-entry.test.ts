import { describe, expect, it } from "vitest";
import {
  emptyFixture,
  fixtureEntry,
  parseMatchName,
  validateFixtureBatch,
} from "@/lib/fixture-entry";

const now = Date.parse("2026-10-27T03:54:00Z");
const row = {
  match: "Simba vs Yanga",
  kickoff: "2026-10-28T18:00",
  p1: "2.10",
  px: "3.20",
  p2: "3.40",
};
describe("combined fixture entry", () => {
  it("takes home and away from one field", () =>
    expect(parseMatchName(row.match)).toEqual({ home: "Simba", away: "Yanga" }));
  it("preserves hyphenated team names", () =>
    expect(parseMatchName("Saint-Etienne vs Paris FC").home).toBe("Saint-Etienne"));
  it("requires two different teams", () =>
    expect(() => parseMatchName("Simba vs simba")).toThrow("tofauti"));
  it("converts Tanzania kickoff regardless of browser timezone", () =>
    expect(fixtureEntry(row, false, now).kickoff).toBe("2026-10-28T15:00:00.000Z"));
  it("requires supplied odds, with no defaults", () =>
    expect(() => fixtureEntry({ ...row, p1: emptyFixture().p1 }, false, now)).toThrow("Odds 1"));
  it("rejects past kickoff", () =>
    expect(() => fixtureEntry({ ...row, kickoff: "2026-10-26T18:00" }, false, now)).toThrow(
      "ujao",
    ));
  it("rejects impossible dates", () =>
    expect(() => fixtureEntry({ ...row, kickoff: "2027-02-30T18:00" }, false, now)).toThrow(
      "Tarehe",
    ));
  it("rejects invalid prices before saving", () =>
    expect(() => fixtureEntry({ ...row, p2: "1.00" }, false, now)).toThrow("Odds 2"));
  it("rejects more than two decimal places", () =>
    expect(() => fixtureEntry({ ...row, px: "3.201" }, false, now)).toThrow("Odds X"));
  it("does not require a draw for two-way sports", () =>
    expect(fixtureEntry({ ...row, px: "" }, true, now).px).toBeUndefined());
  it("returns multiple fixtures in one batch", () =>
    expect(
      validateFixtureBatch([row, { ...row, match: "Azam vs Coastal Union" }], false, now),
    ).toHaveLength(2));
  it("rejects duplicate fixtures", () =>
    expect(() => validateFixtureBatch([row, row], false, now)).toThrow("Mechi 2"));
});
