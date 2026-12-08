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

export function footerText(homepage: Json | undefined, brand = "WinPari"): FooterText {
  const footer = record(record(homepage)["footer"]);
  const text = (key: string, fallback: string) =>
    typeof footer[key] === "string" && footer[key].trim() ? footer[key] : fallback;
  return {
    title: text("title", brand),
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
