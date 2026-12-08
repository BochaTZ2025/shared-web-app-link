import { describe, expect, it } from "vitest";
import { countryFromPhone, currencyForCountry, normalizeCountryPhone } from "@/lib/countries";

describe("country phone numbers", () => {
  it("uses UGX for Uganda and TZS for Tanzania payment displays", () => {
    expect(currencyForCountry("UG")).toBe("UGX");
    expect(currencyForCountry("TZ")).toBe("TZS");
  });
  it("normalises Kenyan, Ugandan and Rwandan numbers", () => {
    expect(normalizeCountryPhone("0712 345 678", "KE")).toBe("254712345678");
    expect(normalizeCountryPhone("0772345678", "UG")).toBe("256772345678");
    expect(normalizeCountryPhone("+250 788 345 678", "RW")).toBe("250788345678");
  });
  it("keeps Tanzanian numbers on the Tanzanian code", () => {
    expect(normalizeCountryPhone("0712345678", "TZ")).toBe("255712345678");
  });
  it("rejects a number from another country", () => {
    expect(normalizeCountryPhone("+254712345678", "UG")).toBeNull();
  });
  it("detects country from a stored number", () => {
    expect(countryFromPhone("256772345678")).toBe("UG");
    expect(countryFromPhone("255712345678")).toBe("TZ");
  });
});
