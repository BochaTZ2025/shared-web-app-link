import { z } from "zod";
import { smsDeliveryStatus } from "./sms";

const providerMessage = z.object({
  success: z.literal(true),
  data: z.object({
    uid: z.string().min(1).max(100),
    status: z.string().max(40),
    failure_reason: z.string().nullable().optional(),
  }),
});
class SmsProviderError extends Error {
  constructor(
    message: string,
    public readonly definiteFailure: boolean,
  ) {
    super(message);
  }
}
export async function swalaRequest(
  path: string,
  body?: unknown,
  idempotencyKey?: string,
): Promise<unknown> {
  const key = process.env["UDC_SWALASMS_API_KEY"];
  const auth = process.env["LOVABLE_API_KEY"];
  if (!key || !auth) throw new SmsProviderError("SwalaSMS haijaunganishwa.", true);
  const headers = new Headers({
    Authorization: `Bearer ${auth}`,
    "X-Connection-Api-Key": key,
    "Content-Type": "application/json",
  });
  if (idempotencyKey) headers.set("Idempotency-Key", idempotencyKey);
  const response = await fetch(`https://connector-gateway.lovable.dev/udc_swalasms${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(15000),
  });
  const raw = await response.text();
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new SmsProviderError(`SwalaSMS HTTP ${response.status}; jibu halijathibitishwa.`, false);
  }
  const envelope = z
    .object({
      success: z.boolean().optional(),
      error: z.object({ message: z.string().max(500).optional() }).optional(),
    })
    .passthrough()
    .safeParse(value);
  if (!response.ok || (envelope.success && envelope.data.success === false)) {
    // Do not log recipients, messages or credentials returned by a provider.
    const detail = envelope.success ? envelope.data.error?.message : undefined;
    console.error("SwalaSMS request failed", response.status);
    throw new SmsProviderError(
      `SwalaSMS HTTP ${response.status}: ${detail ?? "Ombi limekataliwa."}`,
      response.status >= 400 && response.status < 500 && response.status !== 409,
    );
  }
  return value;
}

export async function sendSmsIds(ids: string[]) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data: rows, error } = await db.rpc("sms_claim", { _ids: ids.slice(0, 20) });
  if (error) throw new Error("Imeshindikana kufungua foleni ya SMS.");
  const outcomes: string[] = [];
  const claimed = rows ?? [];
  for (let offset = 0; offset < claimed.length; offset += 5) {
    await Promise.all(
      claimed.slice(offset, offset + 5).map(async (row) => {
        let status: string = "uncertain";
        let providerUid: string | null = null;
        let failure: string | null = null;
        try {
          const response = await swalaRequest(
            "/v1/sms/messages",
            { sender_id: row.sender_id, recipient: row.recipient, message: row.message },
            `winpari-sms-${row.id}`,
          );
          const result = providerMessage.parse(response);
          status = smsDeliveryStatus(result.data.status);
          providerUid = result.data.uid;
          failure = result.data.failure_reason ?? null;
        } catch (e) {
          status = e instanceof SmsProviderError && e.definiteFailure ? "failed" : "uncertain";
          failure =
            e instanceof SmsProviderError
              ? e.message
              : "Jibu la SMS halijathibitishwa; kagua SwalaSMS kabla ya kurudia.";
        }
        const { error: saved } = await db
          .from("sms_outbox")
          .update({ status, provider_uid: providerUid, last_error: failure })
          .eq("id", row.id)
          .eq("claim_token", row.claim_token ?? "")
          .eq("status", "sending");
        if (saved) console.error("SMS delivery status could not be persisted");
        outcomes.push(status);
      }),
    );
  }
  return {
    attempted: outcomes.length,
    accepted: outcomes.filter((s) => ["accepted", "sent", "delivered"].includes(s)).length,
    failed: outcomes.filter((s) => s === "failed").length,
    uncertain: outcomes.filter((s) => s === "uncertain").length,
  };
}

type PaymentLookup =
  | { transactionId: string }
  | { reference: string }
  | { gatewayOrderId: string }
  | { withdrawalId: string }
  | { withdrawalProviderRef: string };
/** Called only after an authenticated action or signature-verified settlement. SMS failure never reverses a payment. */
export async function dispatchPaymentSms(lookup: PaymentLookup) {
  try {
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    let transactionId: string | null = "transactionId" in lookup ? lookup.transactionId : null;
    if ("reference" in lookup || "gatewayOrderId" in lookup) {
      const q = db.from("transactions").select("id");
      const { data } = await (
        "reference" in lookup
          ? q.eq("reference", lookup.reference)
          : q.eq("gateway_order_id", lookup.gatewayOrderId)
      ).maybeSingle();
      transactionId = data?.id ?? null;
    }
    if ("withdrawalId" in lookup || "withdrawalProviderRef" in lookup) {
      const q = db.from("withdrawals").select("transaction_id");
      const { data } = await (
        "withdrawalId" in lookup
          ? q.eq("id", lookup.withdrawalId)
          : q.eq("provider_ref", lookup.withdrawalProviderRef)
      ).maybeSingle();
      transactionId = data?.transaction_id ?? null;
    }
    if (!transactionId) return;
    const { data } = await db
      .from("sms_outbox")
      .select("id")
      .eq("transaction_id", transactionId)
      .eq("status", "pending")
      .limit(3);
    if (data?.length) await sendSmsIds(data.map((row) => row.id));
  } catch {
    console.error("Payment SMS remains queued for admin review");
  }
}

export async function refreshSmsStatuses() {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data, error } = await db
    .from("sms_outbox")
    .select("id,provider_uid,status")
    .in("status", ["accepted", "sent"])
    .not("provider_uid", "is", null)
    .order("created_at")
    .limit(20);
  if (error) throw error;
  let updated = 0;
  for (const row of data ?? []) {
    if (!row.provider_uid) continue;
    const result = providerMessage.parse(
      await swalaRequest(`/v1/sms/messages/${encodeURIComponent(row.provider_uid)}`),
    );
    if (result.data.uid !== row.provider_uid) throw new Error("SwalaSMS reference mismatch");
    const { error: saveError } = await db
      .from("sms_outbox")
      .update({
        status: smsDeliveryStatus(result.data.status),
        last_error: result.data.failure_reason ?? null,
      })
      .eq("id", row.id)
      .eq("provider_uid", row.provider_uid)
      .in("status", ["accepted", "sent"]);
    if (saveError) throw saveError;
    updated++;
  }
  return { updated };
}
