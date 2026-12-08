import { describe, expect, it } from "vitest";
import { withFooterText, withHomepageSettings } from "@/lib/footer-settings";

const text = {
  title: "Example",
  message_sw: "sw",
  message_en: "en",
  back_sw: "up-sw",
  back_en: "up-en",
};

describe("independent footer settings persistence", () => {
  it("preserves homepage configuration and unknown footer fields when updating footer text", () => {
    expect(
      withFooterText(
        { featured_leagues: ["League"], strip_url: "/promotions", footer: { extra: true } },
        text,
      ),
    ).toEqual({
      featured_leagues: ["League"],
      strip_url: "/promotions",
      footer: { extra: true, ...text },
    });
  });
  it("retains footer configuration when homepage promotion fields are saved", () => {
    expect(withHomepageSettings({ footer: text, other: 7 }, { strip_text: "New" })).toEqual({
      footer: text,
      other: 7,
      strip_text: "New",
    });
  });
});
