import { z } from "zod";

export const SMS_SENDER = "Winpari Tz";
export const manualSmsSchema = z.object({
  userIds: z.array(z.string().uuid()).min(1).max(100),
  message: z.string().trim().min(1).max(1000),
  requestId: z.string().uuid(),
});
export const smsListSchema = z.object({
  page: z.number().int().min(0).max(10000).default(0),
  search: z
    .string()
    .trim()
    .max(80)
    .regex(/^[\p{L}\p{N}+\s.-]*$/u)
    .default(""),
});
export function smsDeliveryStatus(status: string): "accepted" | "sent" | "delivered" | "failed" {
  if (status === "delivered") return "delivered";
  if (status === "sent") return "sent";
  if (["failed", "rejected", "undeliverable"].includes(status)) return "failed";
  return "accepted";
}
export const smsStatusLabels: Record<string, string> = {
  pending: "Inasubiri",
  sending: "Inatumwa",
  accepted: "Imepokelewa na SwalaSMS",
  sent: "Imetumwa",
  delivered: "Imefika",
  failed: "Imeshindikana",
  uncertain: "Inahitaji ukaguzi",
};
