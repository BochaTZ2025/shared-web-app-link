import { describe, expect, it } from "vitest";
import { verifyTrivaSignature, isTrivaCountry, TRIVA_SLUG } from "@/lib/trivapesa";
import { ablinerSign } from "@/lib/abliner-sign";

it("retains TrivaPesa mappings only for historical Kenya, Uganda and Rwanda settlement", () => {
  expect(TRIVA_SLUG).toEqual({ KE: "kenya", UG: "uganda", RW: "rwanda" });
  for (const country of ["KE", "UG", "RW"]) expect(isTrivaCountry(country)).toBe(true);
  expect(isTrivaCountry("TZ")).toBe(false);
});

describe("TrivaPesa webhook signature", () => {
  it("accepts a valid signature and rejects a tampered body", async () => {
    const t = 1727366400,
      body = '{"event":"collection.success"}';
    const v1 = await ablinerSign("secret", `${t}.${body}`);
    expect(await verifyTrivaSignature("secret", body, `t=${t},v1=${v1}`, t)).toBe(true);
    expect(await verifyTrivaSignature("secret", body + " ", `t=${t},v1=${v1}`, t)).toBe(false);
  });
  it("rejects signatures older than 5 minutes", async () => {
    const t = 1727366400,
      body = "{}";
    const v1 = await ablinerSign("secret", `${t}.${body}`);
    expect(await verifyTrivaSignature("secret", body, `t=${t},v1=${v1}`, t + 301)).toBe(false);
  });
});
