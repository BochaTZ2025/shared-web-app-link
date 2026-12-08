import { sonicId } from "./sonicpesa";

export function confirmedSonicPayment(
  result: Record<string, unknown>,
  orderId: string,
  amount: number,
) {
  const status = String(result["payment_status"] ?? "").toUpperCase();
  if (!["SUCCESS", "COMPLETED"].includes(status)) return null;
  if (
    result["order_id"] !== orderId ||
    Number(result["amount"]) !== amount ||
    result["currency"] !== "TZS"
  )
    throw new Error("Taarifa za malipo hazilingani na ombi.");
  const reference = sonicId.safeParse(result["transid"]);
  if (!reference.success) throw new Error("Uthibitisho wa malipo haujakamilika.");
  return { amount, currency: "TZS", reference: reference.data };
}

export function sonicSettlementStatus(result: unknown) {
  if (result === "credited" || result === "already_successful") return "successful";
  throw new Error("Malipo yanahitaji kukaguliwa na msaada.");
}
