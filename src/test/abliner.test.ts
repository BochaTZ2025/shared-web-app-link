import { describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { ablinerSign, safeEqual, PAID, FAILED } from "@/lib/abliner-sign";

describe("Abliner Pay signature", () => {
  it("matches Abliner's HMAC-SHA256 of '<timestamp>.<body>'", async () => {
    const msg = '1700000000.{"amount":5000}';
    expect(await ablinerSign("secret", msg)).toBe(
      createHmac("sha256", "secret").update(msg).digest("hex"),
    );
  });
  it("rejects a wrong signature", async () => {
    const good = await ablinerSign("secret", "1.x");
    expect(safeEqual(good, await ablinerSign("other", "1.x"))).toBe(false);
  });
  it("credits only paid statuses", () => {
    expect(PAID).toContain("successful");
    expect(PAID).not.toContain("pending");
    expect(FAILED).toContain("expired");
  });
});
