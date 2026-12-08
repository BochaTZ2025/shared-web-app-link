import { ablinerSign, safeEqual } from "@/lib/abliner-sign";

export const TRIVAPESA_API = "https://api.trivapesa.com/api/v1";

/** Legacy TrivaPesa mappings are retained only to settle historical Kenya/Uganda/Rwanda payments. */
export const TRIVA_SLUG = { KE: "kenya", UG: "uganda", RW: "rwanda" } as const;
export type TrivaCountry = keyof typeof TRIVA_SLUG;
export const isTrivaCountry = (c: string): c is TrivaCountry => c in TRIVA_SLUG;

/** Verifies `X-TrivaPesa-Signature: t=<ts>,v1=<hex>` over "<t>.<raw body>" within a 5-minute window. */
export async function verifyTrivaSignature(
  secret: string,
  rawBody: string,
  header: string,
  nowSec = Math.floor(Date.now() / 1000),
  tolerance = 300,
) {
  const parts = Object.fromEntries(
    header.split(",").map((p) => {
      const i = p.indexOf("=");
      return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
    }),
  );
  const t = Number(parts["t"]);
  const v1 = String(parts["v1"] ?? "").toLowerCase();
  if (!t || !v1 || Math.abs(nowSec - t) > tolerance) return false;
  const expected = await ablinerSign(secret, `${t}.${rawBody}`);
  return safeEqual(expected, v1);
}

export type TrivaTx = {
  reference?: string;
  external_id?: string;
  status?: string;
  amount?: number;
  currency?: string;
  type?: string;
  failure?: { reason?: string } | null;
};
