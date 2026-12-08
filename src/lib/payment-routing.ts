import {
  countryFromPhone,
  isActiveCountry,
  normalizeCountryPhone,
  type CountryCode,
} from "@/lib/countries";
import { detectNetwork } from "@/lib/network";

export function gatewayEnabled(settings: unknown, gateway: "SONICPESA" | "ABLINER" | "TAIFAPAY") {
  if (!settings || typeof settings !== "object" || Array.isArray(settings))
    return gateway !== "TAIFAPAY";
  const value = (settings as Record<string, unknown>)[
    gateway === "SONICPESA"
      ? "sonicpesa_enabled"
      : gateway === "TAIFAPAY"
        ? "taifapay_enabled"
        : "abliner_enabled"
  ];
  if (gateway === "TAIFAPAY") return value === true;
  return value === undefined || value === true;
}

export function requireGatewayEnabled(
  settings: unknown,
  gateway: "SONICPESA" | "ABLINER" | "TAIFAPAY",
) {
  if (!gatewayEnabled(settings, gateway)) {
    throw new Error(
      `Malipo ya ${gateway === "SONICPESA" ? "Tanzania Vodacom" : gateway === "TAIFAPAY" ? "TaifaPay Tanzania" : "Tanzania Airtel/Yas/Halotel na Uganda"} yamesitishwa kwa sasa.`,
    );
  }
}

/** Resolves a new payment to its only permitted gateway; unsupported countries and networks are rejected. */
export function depositGateway(
  phone: string,
  settings?: unknown,
): "SONICPESA" | "ABLINER" | "TAIFAPAY" {
  const digits = phone.replace(/\D/g, "");
  const country = countryFromPhone(digits);
  if (!isActiveCountry(country)) throw new Error("Malipo yanapatikana Tanzania na Uganda tu.");
  if (country === "UG") {
    if (!normalizeCountryPhone(digits, "UG")) throw new Error("Weka namba sahihi ya Uganda.");
    return "ABLINER";
  }
  if (!/^(?:0|255)[67]\d{8}$/.test(digits)) throw new Error("Weka namba sahihi ya simu.");
  const network = detectNetwork(digits);
  if (!network) throw new Error("Mtandao wa simu haujatambuliwa.");
  if (gatewayEnabled(settings, "TAIFAPAY")) return "TAIFAPAY";
  return network.id === "voda" ? "SONICPESA" : "ABLINER";
}

/** Country of the signed-in account, read from its phone-derived email. */
function accountCountry(accountEmail: unknown): CountryCode {
  return countryFromPhone(String(accountEmail ?? "").split("@")[0] ?? "");
}

export type AblinerPayment = { country: "TZ" | "UG"; phone: string; currency: "TZS" | "UGX" };

/** Validates the account, phone, network, currency and gateway together before an Abliner request. */
export function ablinerDepositDetails(
  accountEmail: unknown,
  depositPhone: string,
): AblinerPayment | null {
  const country = accountCountry(accountEmail);
  if (country !== "TZ" && country !== "UG") return null;
  const phone = normalizeCountryPhone(depositPhone, country);
  if (!phone) return null;
  try {
    if (depositGateway(phone) !== "ABLINER") return null;
  } catch {
    return null;
  }
  return { country, phone, currency: country === "UG" ? "UGX" : "TZS" };
}

/** Validates the currency and network again before an admin sends an approved Abliner payout. */
export function ablinerPayoutCurrency(country: unknown, phone: string): "TZS" | "UGX" {
  if (country === "TZ") {
    const network = detectNetwork(phone);
    if (!network || network.id === "voda")
      throw new Error("Abliner Tanzania ni kwa Airtel, Yas na Halotel pekee.");
    return "TZS";
  }
  if (country === "UG" && countryFromPhone(phone) === "UG" && normalizeCountryPhone(phone, "UG"))
    return "UGX";
  throw new Error("Abliner ni kwa Tanzania Airtel/Yas/Halotel na Uganda pekee.");
}

/** SonicPesa handles Tanzania Vodacom deposits only. */
export function sonicpesaAllowed(accountEmail: unknown, depositPhone: string) {
  if (accountCountry(accountEmail) !== "TZ") return false;
  try {
    return depositGateway(depositPhone) === "SONICPESA";
  } catch {
    return false;
  }
}
