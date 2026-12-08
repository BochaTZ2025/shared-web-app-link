import { z } from "zod";

export const taifaPaymentSchema = z.object({
  reference: z.string().min(1).max(120),
  external_id: z.string().nullable(),
  amount: z.coerce.number().positive().finite(),
  currency: z.string().max(10),
  phone: z.string().min(9).max(20),
  status: z.enum(["PENDING", "SUCCESS", "CANCELLED", "REJECTED", "FAILED"]),
});
export type TaifaPayment = z.infer<typeof taifaPaymentSchema>;
export function verifyTaifaPayment(
  payment: TaifaPayment,
  tx: { reference: string; amount: number; phone: string | null; gateway_order_id: string | null },
) {
  if (
    payment.reference !== tx.gateway_order_id ||
    payment.external_id !== tx.reference ||
    payment.amount !== Number(tx.amount) ||
    payment.currency !== "TZS" ||
    payment.phone.replace(/\D/g, "") !== tx.phone
  ) {
    throw new Error("TaifaPay: taarifa za malipo hazilingani na ombi.");
  }
  return payment;
}
