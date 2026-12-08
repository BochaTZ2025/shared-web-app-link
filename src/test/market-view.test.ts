import { describe, expect, it } from "vitest";
import type { Market } from "@/lib/matches";
import { marketGroup, previewMarkets, suppliedMarkets } from "@/lib/market-view";

const market = (name: string, sort: number, prices: number[] = [2.35, 3.1]): Market => ({
  id: name,
  name,
  status: "open",
  sort,
  odds: prices.map((price, i) => ({
    id: `${name}-${i}`,
    label: String(i),
    price,
    sort: i,
    result: "pending",
  })),
});
describe("supplied football market display", () => {
  it("preserves all real markets and exact odds without inventing absent prices", () => {
    const rows = [
      market("1X2", 0),
      market("Correct Score", 1, [25]),
      market("Missing", 2, []),
      market("Invalid", 3, [0, NaN, 1]),
    ];
    expect(suppliedMarkets(rows).map((m) => [m.name, m.odds.map((o) => o.price)])).toEqual([
      ["1X2", [2.35, 3.1]],
      ["Correct Score", [25]],
    ]);
    expect(rows[3]?.odds).toHaveLength(3);
  });
  it("previews three supplied markets while the full list retains every market", () => {
    const rows = [
      market("1X2", 0),
      market("Double Chance", 1),
      market("Both Teams To Score", 2),
      market("Over/Under 2.5", 3),
    ];
    expect(previewMarkets(rows).map((m) => m.name)).toEqual([
      "1X2",
      "Double Chance",
      "Both Teams To Score",
    ]);
    expect(previewMarkets(rows, "Over/Under 2.5")[0]?.name).toBe("Over/Under 2.5");
    expect(suppliedMarkets(rows)).toHaveLength(4);
  });
  it("does not create 1UP or 2UP when missing and retains ordinary markets", () => {
    const rows = [market("1X2", 0), market("Double Chance", 1)];
    expect(previewMarkets(rows, "1X2", true).map((m) => m.name)).toEqual(["1X2", "Double Chance"]);
  });
  it("groups only existing markets into results, goals, periods and handicap", () => {
    expect(
      ["1X2", "Both Teams To Score", "Over/Under 2.5", "Half Time Result", "Asian Handicap"].map(
        marketGroup,
      ),
    ).toEqual(["Matokeo", "Mabao", "Mabao", "Vipindi", "Handicap"]);
  });
});
