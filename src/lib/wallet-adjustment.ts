import { z } from "zod";

export const walletAdjustmentSchema = z
  .object({
    direction: z.enum(["add", "deduct"]),
    amount: z.coerce.number().finite().positive(),
    balance: z.number().finite().nonnegative(),
    note: z.string().trim().min(3).max(1000),
  })
  .superRefine((value, ctx) => {
    if (value.direction === "deduct" && value.amount > value.balance) {
      ctx.addIssue({
        code: "custom",
        path: ["amount"],
        message: "Kiasi kinazidi salio la mtumiaji.",
      });
    }
  });

export function signedWalletAdjustment(value: z.input<typeof walletAdjustmentSchema>) {
  const data = walletAdjustmentSchema.parse(value);
  return data.direction === "deduct" ? -data.amount : data.amount;
}
