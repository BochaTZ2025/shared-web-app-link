import { describe, it, expect } from "vitest";
import { signupSchema, agentDateRange } from "@/lib/agents";
const signup = { phone: "0712345678", password: "1234", confirm: "1234", promo: "", age: true };
describe("agent registration rules", () => {
  it("allows signup without a promo code", () =>
    expect(signupSchema.safeParse(signup).success).toBe(true));
  it("rejects mismatched confirmation", () =>
    expect(signupSchema.safeParse({ ...signup, confirm: "4321" }).success).toBe(false));
  it("requires four numeric PIN digits", () =>
    expect(signupSchema.safeParse({ ...signup, password: "12345", confirm: "12345" }).success).toBe(
      false,
    ));
  it("normalizes promo codes", () =>
    expect(signupSchema.parse({ ...signup, promo: " agent5 " }).promo).toBe("AGENT5"));
  it("requires adult confirmation", () =>
    expect(signupSchema.safeParse({ ...signup, age: false }).success).toBe(false));
});
describe("Tanzania agent report boundaries", () => {
  it("starts today at Tanzania midnight", () =>
    expect(agentDateRange("today", "", "", new Date("2026-10-28T22:00:00Z")).from).toBe(
      "2026-10-28T21:00:00.000Z",
    ));
  it("includes the full final custom day", () =>
    expect(agentDateRange("custom", "2026-10-01", "2026-10-29").to).toBe(
      "2026-10-29T21:00:00.000Z",
    ));
});
