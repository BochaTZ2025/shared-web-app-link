import type { Json } from "@/integrations/supabase/types";

export type FooterText = {
  title: string;
  message_sw: string;
  message_en: string;
  back_sw: string;
  back_en: string;
};

function record(value: Json | undefined): Record<string, Json | undefined> {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

const BRAND = "WinPari";
// Settings rows created before the rebrand still store the old brand name.
const isLegacyBrand = (value: string) => /bongo/i.test(value);

export function footerText(homepage: Json | undefined, brand = BRAND): FooterText {
  const footer = record(record(homepage)["footer"]);
  const text = (key: string, fallback: string) =>
    typeof footer[key] === "string" && footer[key].trim() ? footer[key] : fallback;
  const fallbackTitle = brand && !isLegacyBrand(brand) ? brand : BRAND;
  const title = text("title", fallbackTitle);
  return {
    title: isLegacyBrand(title) ? BRAND : title,
    message_sw: text("message_sw", "Usitumie pesa unazohitaji kwa matumizi muhimu."),
    message_en: text("message_en", "Never gamble money you need for essentials."),
    back_sw: text("back_sw", "Rudi juu"),
    back_en: text("back_en", "Back to top"),
  };
}

export function withFooterText(homepage: Json | undefined, text: FooterText): Json {
  return { ...record(homepage), footer: { ...record(record(homepage)["footer"]), ...text } };
}

export function withHomepageSettings(
  homepage: Json | undefined,
  fields: Record<string, Json>,
): Json {
  return { ...record(homepage), ...fields };
}
