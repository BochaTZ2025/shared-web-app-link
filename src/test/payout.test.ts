import { describe, it, expect } from "vitest";
import { calcPayout } from "@/lib/payout";

const rules = [
  { legs: 3, pct: 3 },
  { legs: 5, pct: 8 },
];

describe("calcPayout", () => {
  it("2 legs at 15% tax: TSH 50,000 stake pays 154,108", () => {
    const p = calcPayout(50000, [1.76, 1.96], {
      tax_rate: 15,
      tax_include_bonus: true,
      bonus_min_odds: 1.2,
      bonus_rules: rules,
    });
    expect(p.gross).toBe(172480);
    expect(p.net).toBe(122480);
    expect(p.bonus).toBe(0);
    expect(p.tax).toBe(18372);
    expect(p.payout).toBe(154108);
  });
  it("3 qualifying legs earn 3% bonus, taxed at 12% including bonus", () => {
    const p = calcPayout(6, [1.29, 1.3, 1.49], {
      tax_rate: 12,
      tax_include_bonus: true,
      bonus_min_odds: 1.2,
      bonus_rules: rules,
    });
    expect(p.bonus).toBe(0.27);
    expect(p.tax).toBe(1.11);
    expect(p.payout).toBe(14.15);
  });
  it("legs below minimum odds do not count toward the bonus", () => {
    const p = calcPayout(1000, [1.1, 1.5, 2], {
      tax_rate: 0,
      tax_include_bonus: true,
      bonus_min_odds: 1.2,
      bonus_rules: rules,
    });
    expect(p.bonusPct).toBe(0);
  });
  it("payout is capped at the maximum payout", () => {
    const p = calcPayout(1000000, [50, 50], {
      tax_rate: 0,
      tax_include_bonus: true,
      bonus_min_odds: 1.2,
      bonus_rules: [],
      max_payout: 50000000,
    });
    expect(p.payout).toBe(50000000);
  });
});
