import { describe, expect, it } from "vitest";
import { confirmedSonicPayment, sonicSettlementStatus } from "@/lib/sonic-settlement";
import { sonicData } from "@/lib/sonicpesa";

const paid = {
  order_id: "sp_order",
  payment_status: "SUCCESS",
  amount: "35000",
  currency: "TZS",
  transid: "provider_1",
};

describe("verified SonicPesa deposit settlement", () => {
  it("accepts the observed provider success envelope for TZS 35,000", () => {
    expect(
      confirmedSonicPayment(sonicData({ status: "success", data: paid }), "sp_order", 35000),
    ).toEqual({ amount: 35000, currency: "TZS", reference: "provider_1" });
  });
  it("does not credit pending or failed deposits", () => {
    for (const payment_status of ["PENDING", "FAILED"])
      expect(confirmedSonicPayment({ ...paid, payment_status }, "sp_order", 35000)).toBeNull();
  });
  it("rejects another order's payment", () => {
    expect(() => confirmedSonicPayment(paid, "sp_other", 35000)).toThrow();
  });
  it("rejects mismatched amount and currency", () => {
    expect(() => confirmedSonicPayment(paid, "sp_order", 70000)).toThrow();
    expect(() => confirmedSonicPayment({ ...paid, currency: "USD" }, "sp_order", 35000)).toThrow();
  });
  it("requires the provider reference", () => {
    expect(() => confirmedSonicPayment({ ...paid, transid: null }, "sp_order", 35000)).toThrow();
  });
  it("reports success only after atomic settlement confirms it", () => {
    expect(sonicSettlementStatus("credited")).toBe("successful");
    expect(sonicSettlementStatus("already_successful")).toBe("successful");
    for (const result of ["not_found", "already_failed", null])
      expect(() => sonicSettlementStatus(result)).toThrow();
  });
});
