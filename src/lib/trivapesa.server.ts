import { TRIVAPESA_API, type TrivaTx } from "./trivapesa";

export async function trivaRequest(
  path: string,
  body?: Record<string, unknown>,
  idempotencyKey?: string,
): Promise<TrivaTx> {
  const key = process.env["UDC_TRIVAPESA_API_KEY"];
  const auth = process.env["LOVABLE_API_KEY"];
  if (!key || !auth) throw new Error("Malipo ya TrivaPesa hayajawekwa");
  const headers: Record<string, string> = {
    Authorization: `Bearer ${auth}`,
    "X-Connection-Api-Key": key,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  const res = await fetch(`https://connector-gateway.lovable.dev/udc_trivapesa/api/v1${path}`, {
    method: body ? "POST" : "GET",
    headers,
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(20000),
  });
  const json = (await res.json().catch(() => null)) as {
    success?: boolean;
    data?: TrivaTx;
    error?: { code?: string; message?: string };
  } | null;
  if (!res.ok || !json || json.success === false) {
    console.error("TrivaPesa error", res.status, json?.error?.code);
    throw new Error(json?.error?.message ?? `TrivaPesa error ${res.status}`);
  }
  return json.data ?? {};
}

/** Settles a TrivaPesa deposit from a verified provider record (webhook or status lookup). */
export async function settleTrivaDeposit(tx: TrivaTx, payload: unknown) {
  const status = String(tx.status ?? "").toUpperCase();
  if (status !== "SUCCESS" && status !== "FAILED") return "pending";
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc("trivapesa_settle_deposit", {
    _ref: String(tx.external_id ?? ""),
    _paid: status === "SUCCESS",
    _amount: Number(tx.amount),
    _currency: String(tx.currency ?? ""),
    _provider_ref: String(tx.reference ?? ""),
    _payload: payload as never,
  });
  if (error) throw new Error("Malipo yanahitaji kukaguliwa na msaada.");
  return String(data);
}
