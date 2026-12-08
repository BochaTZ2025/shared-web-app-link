import { expect, it } from "vitest";
import { ACTIVE_COUNTRY_LIST } from "@/lib/countries";
import {
  ablinerDepositDetails,
  ablinerPayoutCurrency,
  depositGateway,
  gatewayEnabled,
  requireGatewayEnabled,
  sonicpesaAllowed,
} from "@/lib/payment-routing";
import { sonicWebhook } from "@/lib/sonicpesa";

it("offers only Tanzania and Uganda for account access", () => {
  expect(ACTIVE_COUNTRY_LIST.map((country) => country.code)).toEqual(["TZ", "UG"]);
});

it("routes every Tanzania Vodacom prefix through SonicPesa", () => {
  for (const prefix of ["72", "74", "75", "76", "79"]) {
    expect(depositGateway(`0${prefix}1234567`)).toBe("SONICPESA");
    expect(depositGateway(`+255${prefix}1234567`)).toBe("SONICPESA");
  }
});

it.each(["66", "68", "69", "78"])(
  "routes Tanzania Airtel prefix %s through Abliner in TZS",
  (prefix) => {
    const local = `0${prefix}1234567`;
    const international = `255${prefix}1234567`;
    expect(depositGateway(local)).toBe("ABLINER");
    expect(ablinerDepositDetails(`${international}@accounts.bongobet.live`, local)).toEqual({
      country: "TZ",
      phone: international,
      currency: "TZS",
    });
  },
);

it.each(["65", "67", "70", "71", "77"])(
  "routes Tanzania Yas prefix %s through Abliner in TZS",
  (prefix) => {
    expect(depositGateway(`0${prefix}1234567`)).toBe("ABLINER");
    expect(
      ablinerDepositDetails(`255${prefix}1234567@accounts.bongobet.live`, `0${prefix}1234567`)
        ?.currency,
    ).toBe("TZS");
  },
);

it.each(["61", "62"])("routes Tanzania Halotel prefix %s through Abliner in TZS", (prefix) => {
  expect(depositGateway(`0${prefix}1234567`)).toBe("ABLINER");
  expect(
    ablinerDepositDetails(`255${prefix}1234567@accounts.bongobet.live`, `0${prefix}1234567`)
      ?.currency,
  ).toBe("TZS");
});

it("routes Uganda international numbers through Abliner in UGX", () => {
  expect(depositGateway("+256772345678")).toBe("ABLINER");
  expect(ablinerDepositDetails("256772345678@accounts.bongobet.live", "0772345678")).toEqual({
    country: "UG",
    phone: "256772345678",
    currency: "UGX",
  });
});

it("rejects cross-country and Vodacom-to-Abliner deposit requests", () => {
  expect(ablinerDepositDetails("255751234567@accounts.bongobet.live", "0751234567")).toBeNull();
  expect(ablinerDepositDetails("255661234567@accounts.bongobet.live", "+256772345678")).toBeNull();
  expect(ablinerDepositDetails("256772345678@accounts.bongobet.live", "0661234567")).toBeNull();
});

it("uses TZS for Tanzania Airtel/Yas/Halotel payouts and UGX for Uganda, never Vodacom", () => {
  expect(ablinerPayoutCurrency("TZ", "255661234567")).toBe("TZS");
  expect(ablinerPayoutCurrency("TZ", "255701234567")).toBe("TZS");
  expect(ablinerPayoutCurrency("TZ", "255621234567")).toBe("TZS");
  expect(ablinerPayoutCurrency("UG", "256772345678")).toBe("UGX");
  expect(() => ablinerPayoutCurrency("TZ", "255751234567")).toThrow("Airtel, Yas na Halotel");
});

it("rejects Kenya and Rwanda for new payments", () => {
  expect(() => depositGateway("254712345678")).toThrow("Tanzania na Uganda tu");
  expect(() => depositGateway("250788123456")).toThrow("Tanzania na Uganda tu");
  expect(sonicpesaAllowed("254768123456@accounts.bongobet.live", "0768123456")).toBe(false);
  expect(sonicpesaAllowed("256772345678@accounts.bongobet.live", "0751234567")).toBe(false);
});

it("rejects unknown networks and incomplete numbers", () => {
  expect(() => depositGateway("0731234567")).toThrow();
  expect(() => depositGateway("0751")).toThrow();
});

it("keeps SonicPesa on Tanzania Vodacom only", () => {
  expect(sonicpesaAllowed("255751234567@accounts.bongobet.live", "0751234567")).toBe(true);
  expect(sonicpesaAllowed("255681234567@accounts.bongobet.live", "0681234567")).toBe(false);
});

it("uses independent gateway switches without changing network routing", () => {
  expect(() =>
    requireGatewayEnabled(
      { sonicpesa_enabled: false, abliner_enabled: true },
      depositGateway("0751234567"),
    ),
  ).toThrow();
  expect(() =>
    requireGatewayEnabled(
      { sonicpesa_enabled: false, abliner_enabled: true },
      depositGateway("0661234567"),
    ),
  ).not.toThrow();
  expect(() =>
    requireGatewayEnabled(
      { sonicpesa_enabled: true, abliner_enabled: false },
      depositGateway("0661234567"),
    ),
  ).toThrow();
  expect(() =>
    requireGatewayEnabled(
      { sonicpesa_enabled: true, abliner_enabled: false },
      depositGateway("256772345678"),
    ),
  ).toThrow();
});

it("preserves existing enabled gateways when flags are absent", () => {
  expect(gatewayEnabled({}, "ABLINER")).toBe(true);
  expect(gatewayEnabled({}, "SONICPESA")).toBe(true);
});

it("accepts the documented flat success webhook but rejects pending payments", () => {
  const event = {
    event: "payment.success",
    order_id: "sp_67890abcdef",
    amount: 10000,
    currency: "TZS",
    status: "SUCCESS",
    transid: "TXN123456",
  };
  expect(sonicWebhook.safeParse(event).success).toBe(true);
  expect(sonicWebhook.safeParse({ ...event, status: "PENDING" }).success).toBe(false);
});
