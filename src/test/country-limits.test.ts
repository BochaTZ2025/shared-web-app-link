import { describe, expect, it } from "vitest";
import { validateCountryLimits } from "@/lib/country-limits";

const ok = {
  enabled: true,
  min_stake: 10,
  max_stake: 50000,
  min_deposit: 50,
  max_deposit: 250000,
  min_withdrawal: 100,
  max_withdrawal: 150000,
};

describe("country limits", () => {
  it("accepts valid limits", () => expect(validateCountryLimits({ KE: ok })).toBeNull());
  it("rejects a minimum stake above the maximum", () =>
    expect(validateCountryLimits({ UG: { ...ok, min_stake: 60000 } })).toMatch(/dau/));
  it("rejects a zero minimum withdrawal", () =>
    expect(validateCountryLimits({ RW: { ...ok, min_withdrawal: 0 } })).toMatch(/kutoa/));
});
