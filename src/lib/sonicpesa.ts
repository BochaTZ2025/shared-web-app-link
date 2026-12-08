import { z } from "zod";

export const SONICPESA_API = "https://api.sonicpesa.com/api/v1";
export const sonicId = z
  .string()
  .min(1)
  .max(150)
  .regex(/^[a-zA-Z0-9_-]+$/);
export const sonicPhone = z
  .string()
  .transform((value) => {
    const digits = value.replace(/\D/g, "");
    return /^0[67]\d{8}$/.test(digits) ? `255${digits.slice(1)}` : digits;
  })
  .pipe(z.string().regex(/^255[67]\d{8}$/, "Weka namba sahihi ya simu"));

export async function sonicSign(secret: string, raw: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

export async function validSonicSignature(secret: string, raw: string, signature: string) {
  if (!/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = await sonicSign(secret, raw);
  let diff = 0;
  for (let i = 0; i < expected.length; i++)
    diff |= expected.charCodeAt(i) ^ signature.toLowerCase().charCodeAt(i);
  return diff === 0;
}

export function sonicData(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("SonicPesa haikutoa jibu sahihi");
  const envelope = value as Record<string, unknown>;
  if (envelope["status"] === "error" || envelope["status"] === "failed")
    throw new Error("SonicPesa haikukubali ombi");
  const data = envelope["data"] ?? envelope;
  if (!data || typeof data !== "object" || Array.isArray(data))
    throw new Error("SonicPesa haikutoa jibu sahihi");
  return data as Record<string, unknown>;
}

const sonicWebhookSchema = z
  .object({
    event: z.enum(["payment.success", "payout.success"]),
    data: z
      .object({
        order_id: sonicId.optional(),
        withdrawal_id: sonicId.optional(),
        amount: z.coerce.number().positive().max(100_000_000),
        currency: z.literal("TZS").optional(),
        transid: sonicId.optional(),
        payment_status: z.string().max(40).optional(),
        status: z.string().max(40).optional(),
      })
      .passthrough(),
  })
  .passthrough()
  .superRefine((value, ctx) => {
    const d = value.data;
    if (
      value.event === "payment.success" &&
      (!d.order_id ||
        !d.transid ||
        d.currency !== "TZS" ||
        !["SUCCESS", "COMPLETED"].includes((d.payment_status ?? d.status)?.toUpperCase() ?? ""))
    )
      ctx.addIssue({ code: "custom", message: "Invalid successful payment" });
    if (
      value.event === "payout.success" &&
      (!d.withdrawal_id || d.status?.toLowerCase() !== "completed")
    )
      ctx.addIssue({ code: "custom", message: "Invalid successful payout" });
  });

export const sonicWebhook = z.preprocess((input) => {
  if (!input || typeof input !== "object" || Array.isArray(input)) return input;
  const event = input as Record<string, unknown>;
  return event["data"] ? input : { event: event["event"], data: event };
}, sonicWebhookSchema);
