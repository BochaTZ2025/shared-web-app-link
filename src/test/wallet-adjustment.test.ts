import { expect, it } from "vitest";
import { signedWalletAdjustment } from "@/lib/wallet-adjustment";

it("reduces a 35000 balance by the chosen 5000 rather than adding money", () => {
  const delta = signedWalletAdjustment({
    direction: "deduct",
    amount: 5000,
    balance: 35000,
    note: "Marekebisho",
  });
  expect(delta).toBe(-5000);
  expect(35000 + delta).toBe(30000);
});
it("permits reducing the balance to zero but not below zero", () => {
  expect(
    signedWalletAdjustment({
      direction: "deduct",
      amount: 35000,
      balance: 35000,
      note: "Marekebisho",
    }),
  ).toBe(-35000);
  expect(() =>
    signedWalletAdjustment({
      direction: "deduct",
      amount: 35001,
      balance: 35000,
      note: "Marekebisho",
    }),
  ).toThrow();
});
it("requires a positive amount and recorded reason", () => {
  expect(() =>
    signedWalletAdjustment({ direction: "add", amount: -1, balance: 35000, note: "Marekebisho" }),
  ).toThrow();
  expect(() =>
    signedWalletAdjustment({ direction: "deduct", amount: 100, balance: 35000, note: "" }),
  ).toThrow();
});
