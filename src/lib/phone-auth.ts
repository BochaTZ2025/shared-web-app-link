/** Normalise a Tanzanian phone number to 2557XXXXXXXX form, or null if invalid. */
export function normalizePhone(input: string): string | null {
  const d = input.replace(/\D/g, "");
  if (/^0[67]\d{8}$/.test(d)) return "255" + d.slice(1);
  if (/^255[67]\d{8}$/.test(d)) return d;
  return null;
}
/** Accounts are keyed by phone; the auth email is derived from it. */
export const phoneToEmail = (p: string) => `${p}@sportwin.app`;
/** 4-digit PINs are padded to meet the minimum password length. */
export const pinToPassword = (pin: string) => `sw-${pin}-pin`;
