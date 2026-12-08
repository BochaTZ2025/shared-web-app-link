import { describe, expect, it } from "vitest";
import { cashoutResult, validAviatorStake, canStartAviatorStake } from "@/lib/aviator";

describe("wallet-backed Aviator", () => {
  it("prevents either stake panel starting a second concurrent or in-flight request", () => {
    expect(canStartAviatorStake(1000, 100, 1000000, 10000, true, false)).toBe(false);
    expect(canStartAviatorStake(200, 100, 1000000, 10000, false, true)).toBe(false);
    expect(canStartAviatorStake(200, 100, 1000000, 10000, false, false)).toBe(true);
  });
  it("rejects a stake above the actual wallet balance", () => {
    expect(validAviatorStake(1000, 100, 1000000, 999)).toBe(false);
    expect(validAviatorStake(1000, 100, 1000000, 1000)).toBe(true);
  });
  it("uses the configured stake limits and rejects non-finite inputs", () => {
    expect(validAviatorStake(99, 100, 1000000, 2000000)).toBe(false);
    expect(validAviatorStake(1000001, 100, 1000000, 2000000)).toBe(false);
    expect(validAviatorStake(Infinity, 100, 1000000, 2000000)).toBe(false);
  });
  it("restores an already-settled cashout from the server without inventing its multiplier", () => {
    expect(cashoutResult({ status: "cashed", cashout_multiplier: 2.54, payout: 2540 })).toEqual({
      at: 2.54,
      payout: 2540,
    });
  });
});
