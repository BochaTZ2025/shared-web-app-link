import { expect, it } from "vitest";
import { paymentState } from "@/lib/payment-receipt";
it("approval never becomes a completed payment receipt", () => {
  expect(paymentState("pending", "approved")).toEqual({
    label: "Imeidhinishwa · malipo yanashughulikiwa",
    complete: false,
  });
  expect(paymentState("successful", "successful").complete).toBe(true);
  expect(paymentState("pending", "processing").complete).toBe(false);
});
it("pending and failed deposits stay incomplete in downloadable records", () => {
  expect(paymentState("pending").complete).toBe(false);
  expect(paymentState("failed").complete).toBe(false);
  expect(paymentState("successful").complete).toBe(true);
});
it("failed or reversed withdrawals cannot be shown as completed", () => {
  expect(paymentState("pending", "failed").complete).toBe(false);
  expect(paymentState("reversed", "rejected").complete).toBe(false);
});
it("only a persisted demo note labels a completed withdrawal as demo", () => {
  expect(paymentState("successful", "successful", "DEMO — no real money sent")).toEqual({
    label: "Ametoa hela (DEMO)",
    complete: true,
    demo: true,
  });
  expect(paymentState("successful", "successful", "Provider confirmed")).toEqual({
    label: "Malipo yamekamilika",
    complete: true,
  });
});
it("an admin-approved agent withdrawal displays Withdraw successful without demo wording", () => {
  expect(
    paymentState("successful", "successful", "Withdraw successful — approved by admin"),
  ).toEqual({ label: "Withdraw successful", complete: true, agent: true });
});
