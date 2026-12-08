import { describe, expect, it } from "vitest";
import { sonicCustomer } from "@/lib/sonic-customer";

describe("SonicPesa phone-only customers", () => {
  it("allows registered phone accounts with no full name", () => {
    expect(
      sonicCustomer({ full_name: null, email: "255725536001@sportwin.app" }, undefined),
    ).toEqual({ buyer_name: "WinPari customer", buyer_email: "255725536001@sportwin.app" });
  });
  it("uses the authenticated account email when the profile email is absent", () => {
    expect(
      sonicCustomer({ full_name: " ", email: null }, "255725536001@sportwin.app").buyer_email,
    ).toBe("255725536001@sportwin.app");
  });
  it("preserves an existing customer name and email", () => {
    expect(
      sonicCustomer(
        { full_name: " Asha ", email: "asha@example.com" },
        "255725536001@sportwin.app",
      ),
    ).toEqual({ buyer_name: "Asha", buyer_email: "asha@example.com" });
  });
  it("does not fabricate an email when account identity is missing", () => {
    expect(() => sonicCustomer({ full_name: null, email: null }, undefined)).toThrow();
  });
});
