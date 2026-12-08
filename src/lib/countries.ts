export type CountryCode = "TZ" | "KE" | "UG" | "RW";

export type Country = {
  code: CountryCode;
  name: string;
  dial: string;
  currency: string;
  flag: string;
  placeholder: string;
  slug: "tanzania" | "kenya" | "uganda" | "rwanda";
};

export const COUNTRIES: Record<CountryCode, Country> = {
  TZ: {
    code: "TZ",
    name: "Tanzania",
    dial: "255",
    currency: "TZS",
    flag: "🇹🇿",
    placeholder: "0712 345 678",
    slug: "tanzania",
  },
  KE: {
    code: "KE",
    name: "Kenya",
    dial: "254",
    currency: "KES",
    flag: "🇰🇪",
    placeholder: "0712 345 678",
    slug: "kenya",
  },
  UG: {
    code: "UG",
    name: "Uganda",
    dial: "256",
    currency: "UGX",
    flag: "🇺🇬",
    placeholder: "0772 345 678",
    slug: "uganda",
  },
  RW: {
    code: "RW",
    name: "Rwanda",
    dial: "250",
    currency: "RWF",
    flag: "🇷🇼",
    placeholder: "0788 345 678",
    slug: "rwanda",
  },
};

export const COUNTRY_LIST = Object.values(COUNTRIES);
export const ACTIVE_COUNTRY_LIST = [COUNTRIES.TZ, COUNTRIES.UG] as const;
export const isActiveCountry = (country: string): country is "TZ" | "UG" =>
  country === "TZ" || country === "UG";
export const currencyForCountry = (country: string | null | undefined) =>
  COUNTRIES[(country ?? "TZ") as CountryCode]?.currency ?? "TZS";

/** Mobile prefixes (first digit after the leading 0) per country. */
const MOBILE_START: Record<CountryCode, RegExp> = { TZ: /^[67]/, KE: /^[17]/, UG: /^7/, RW: /^7/ };

/** Normalise a phone number for a country to its international form (e.g. 2547XXXXXXXX), or null if invalid. */
export function normalizeCountryPhone(input: string, country: CountryCode): string | null {
  const c = COUNTRIES[country];
  const d = input.replace(/\D/g, "");
  let local: string | null = null;
  if (d.length === 10 && d.startsWith("0")) local = d.slice(1);
  else if (d.length === 12 && d.startsWith(c.dial)) local = d.slice(3);
  else if (d.length === 9) local = d;
  if (!local || !MOBILE_START[country].test(local)) return null;
  return c.dial + local;
}

/** Country for an international phone number (2557…, 2547…), defaulting to Tanzania. */
export function countryFromPhone(intl: string): CountryCode {
  const d = intl.replace(/\D/g, "");
  return COUNTRY_LIST.find((c) => d.startsWith(c.dial))?.code ?? "TZ";
}
