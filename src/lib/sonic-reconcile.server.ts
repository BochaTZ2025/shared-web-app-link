import { sonicRequest } from "./sonicpesa.server";
import { confirmedSonicPayment, sonicSettlementStatus } from "./sonic-settlement";

export async function reconcileSonicDeposit(tx: { gateway_order_id: string; amount: number }) {
  const result = await sonicRequest("/payment/order_status", { order_id: tx.gateway_order_id });
  const payment = confirmedSonicPayment(result, tx.gateway_order_id, Number(tx.amount));
  if (!payment) return { status: "pending" };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc("sonicpesa_settle_deposit", {
    _order_id: tx.gateway_order_id,
    _amount: payment.amount,
    _currency: payment.currency,
    _provider_ref: payment.reference,
    _payload: result as never,
  });
  if (error) throw new Error("Malipo yanahitaji kukaguliwa na msaada.");
  const { dispatchPaymentSms } = await import("./sms.server");
  await dispatchPaymentSms({ gatewayOrderId: tx.gateway_order_id });
  return { status: sonicSettlementStatus(data) };
}
