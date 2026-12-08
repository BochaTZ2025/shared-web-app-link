import { describe, expect, it } from "vitest";
import { detectNetwork, formatLocalPhone } from "@/lib/network";

describe("detectNetwork", () => {
  it("detects Vodacom", () => expect(detectNetwork("0754123456")?.id).toBe("voda"));
  it("detects Yas", () => expect(detectNetwork("0712345678")?.id).toBe("yas"));
  it("detects Airtel", () => expect(detectNetwork("+255 688 123 456")?.id).toBe("airtel"));
  it.each(["066", "069", "078"])(
    "detects Airtel prefix %s in local and international formats",
    (prefix) => {
      expect(detectNetwork(`${prefix}1234567`)?.id).toBe("airtel");
      expect(detectNetwork(`+255${prefix.slice(1)}1234567`)?.id).toBe("airtel");
    },
  );
  it("detects Yas prefix 070 in local and international formats", () => {
    expect(detectNetwork("0701234567")?.id).toBe("yas");
    expect(detectNetwork("255701234567")?.id).toBe("yas");
  });
  it("detects Halotel", () => expect(detectNetwork("255621234567")?.id).toBe("halotel"));
  it("detects 072 as Vodacom", () => expect(detectNetwork("0721234567")?.id).toBe("voda"));
  it("returns null for unknown prefix", () => expect(detectNetwork("0731234567")).toBeNull());
  it("formats while typing", () => expect(formatLocalPhone("255754123456")).toBe("0754 123 456"));
});
