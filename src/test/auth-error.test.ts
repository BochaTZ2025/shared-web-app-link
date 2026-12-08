import { describe, expect, it } from "vitest";
import { authErrorMessage, isEmailDeliveryLimit } from "@/lib/auth-error";

describe("account error classification", () => {
  it("identifies the project email quota without confusing it with request throttling", () => {
    expect(isEmailDeliveryLimit({ status: 429, code: "over_email_send_rate_limit" })).toBe(true);
    expect(isEmailDeliveryLimit({ status: 429, code: "over_request_rate_limit" })).toBe(false);
    expect(isEmailDeliveryLimit({ message: "email rate limit exceeded" })).toBe(true);
    expect(isEmailDeliveryLimit(null)).toBe(false);
  });
  it("does not blame credentials for password or signup service failures", () => {
    for (const status of [500, 504]) {
      expect(authErrorMessage({ status, message: "context deadline exceeded" })).toContain(
        "Huduma ya akaunti",
      );
    }
  });
  it("identifies rejected credentials", () => {
    expect(authErrorMessage({ status: 400, code: "invalid_credentials" })).toBe(
      "Namba ya simu au PIN si sahihi.",
    );
  });
  it("distinguishes throttling and network errors", () => {
    expect(authErrorMessage({ status: 429 })).toContain("mara nyingi");
    expect(authErrorMessage(new TypeError("Failed to fetch"))).toContain("Huduma ya akaunti");
  });
});
