import { z } from "zod";
import { taifaPaymentSchema, verifyTaifaPayment } from "./taifapay";

export async function taifaRequest(path: string, body?: unknown): Promise<unknown> {
  const key = process.env["UDC_TAIFAPAY_API_KEY"];
  const auth = process.env["LOVABLE_API_KEY"];
  if (!key || !auth) throw new Error("TaifaPay haijaunganishwa.");
  const response = await fetch(
    `https://connector-gateway.lovable.dev/udc_taifapay/api/public/v1${path}`,
    {
      method: body === undefined ? "GET" : "POST",
      headers: {
        Authorization: `Bearer ${auth}`,
        "X-Connection-Api-Key": key,
        "Content-Type": "application/json",
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(20000),
    },
  );
  const result = z
    .object({
      success: z.boolean(),
      data: z.unknown().optional(),
      error: z.object({ message: z.string().max(500) }).optional(),
    })
    .parse(await response.json());
  if (!response.ok || !result.success) {
    console.error("TaifaPay request failed", response.status);
    throw new Error(
      `TaifaPay HTTP ${response.status}: ${result.error?.message ?? "Ombi halijathibitishwa."}`,
    );
  }
  return result.data;
}
export async function reconcileTaifaDeposit(tx: {
  id: string;
  reference: string;
  amount: number;
  phone: string | null;
  gateway_order_id: string | null;
}) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  let orderId = tx.gateway_order_id;
  if (!orderId) {
    // Recover an uncertain creation by its immutable external_id; never issue another USSD push.
    const list = z.array(taifaPaymentSchema).parse(await taifaRequest("/payments?limit=100"));
    const payment = list.find((p) => p.external_id === tx.reference);
    if (!payment) return { status: "pending" };
    verifyTaifaPayment(payment, { ...tx, gateway_order_id: payment.reference });
    const { error } = await db
      .from("transactions")
      .update({ gateway_order_id: payment.reference })
      .eq("id", tx.id)
      .is("gateway_order_id", null);
    if (error) throw error;
    orderId = payment.reference;
  }
  const payment = verifyTaifaPayment(
    taifaPaymentSchema.parse(await taifaRequest(`/payments/${encodeURIComponent(orderId)}`)),
    { ...tx, gateway_order_id: orderId },
  );
  if (payment.status === "PENDING") return { status: "pending" };
  const { data, error } = await db.rpc("taifapay_settle_deposit", {
    _reference: payment.reference,
    _external_id: tx.reference,
    _amount: payment.amount,
    _currency: payment.currency,
    _phone: payment.phone.replace(/\D/g, ""),
    _status: payment.status,
    _payload: payment,
  });
  if (error) throw new Error("TaifaPay: malipo yanahitaji ukaguzi.");
  const { dispatchPaymentSms } = await import("./sms.server");
  await dispatchPaymentSms({ transactionId: tx.id });
  return { status: data === "already_successful" ? "successful" : (data ?? "pending") };
}
