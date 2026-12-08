import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { manualSmsSchema, smsListSchema } from "./sms";

async function requireSmsAdmin(context: { supabase: SupabaseClient<Database>; userId: string }) {
  const { data, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  if (error || !data) throw new Error("Admin pekee anaruhusiwa kutumia SMS.");
}
export const listSmsAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => smsListSchema.parse(input))
  .handler(async ({ data, context }) => {
    await requireSmsAdmin(context);
    let contactsQuery = context.supabase
      .from("profiles")
      .select("id,phone,full_name,country", { count: "exact" })
      .eq("status", "active")
      .in("country", ["TZ", "UG"])
      .order("created_at", { ascending: false })
      .order("id")
      .range(data.page * 50, data.page * 50 + 49);
    if (data.search)
      contactsQuery = contactsQuery.or(
        `phone.ilike.%${data.search}%,full_name.ilike.%${data.search}%`,
      );
    const [contacts, history, settings] = await Promise.all([
      contactsQuery,
      context.supabase
        .from("sms_outbox")
        .select("id,recipient,message,kind,status,last_error,provider_uid,attempts,created_at")
        .order("created_at", { ascending: false })
        .limit(100),
      context.supabase
        .from("sms_settings")
        .select("sender_id,deposit_enabled,withdrawal_enabled")
        .eq("id", 1)
        .single(),
    ]);
    if (contacts.error || history.error || settings.error)
      throw new Error("Imeshindikana kupakia SMS.");
    return {
      contacts: contacts.data ?? [],
      total: contacts.count ?? 0,
      history: history.data ?? [],
      settings: settings.data,
    };
  });
export const getSmsBalance = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireSmsAdmin(context);
    const { swalaRequest } = await import("./sms.server");
    const result = z
      .object({
        success: z.literal(true),
        data: z.object({
          balance: z.coerce.number(),
          countries: z
            .array(z.object({ country: z.string(), balance: z.coerce.number() }))
            .optional(),
        }),
      })
      .parse(await swalaRequest("/v1/balance"));
    return { balance: result.data.balance, countries: result.data.countries ?? [] };
  });
export const sendCustomerSms = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => manualSmsSchema.parse(input))
  .handler(async ({ data, context }) => {
    await requireSmsAdmin(context);
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data: ids, error } = await db.rpc("admin_queue_sms", {
      _user_ids: data.userIds,
      _message: data.message,
      _request_id: data.requestId,
      _actor_id: context.userId,
    });
    if (error) throw new Error(error.message);
    const { sendSmsIds } = await import("./sms.server");
    const result = await sendSmsIds(ids ?? []);
    return { ...result, total: ids?.length ?? 0 };
  });
export const updateSmsSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ deposit: z.boolean(), withdrawal: z.boolean() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await requireSmsAdmin(context);
    const { error } = await context.supabase
      .from("sms_settings")
      .update({ deposit_enabled: data.deposit, withdrawal_enabled: data.withdrawal })
      .eq("id", 1);
    if (error) throw error;
    return { saved: true };
  });
export const processSmsQueue = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ action: z.enum(["send", "refresh"]) }).parse(input))
  .handler(async ({ data, context }) => {
    await requireSmsAdmin(context);
    const { sendSmsIds, refreshSmsStatuses } = await import("./sms.server");
    if (data.action === "refresh") return refreshSmsStatuses();
    const { data: rows, error } = await context.supabase
      .from("sms_outbox")
      .select("id")
      .in("status", ["pending", "failed"])
      .order("created_at")
      .limit(20);
    if (error) throw error;
    return sendSmsIds((rows ?? []).map((row) => row.id));
  });
/** Uses the existing owner-scoped atomic withdrawal RPC; no new financial rules. */
export const requestWithdrawalWithSms = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        amount: z.number().positive().finite(),
        phone: z.string().min(9).max(25),
        provider: z.enum(["M-Pesa", "ABLINER"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: id, error } = await context.supabase.rpc("request_withdrawal", {
      _amount: data.amount,
      _phone: data.phone,
      _provider: data.provider,
    });
    if (error) throw error;
    if (id) {
      const { dispatchPaymentSms } = await import("./sms.server");
      await dispatchPaymentSms({ withdrawalId: id });
    }
    return id;
  });
export const reviewWithdrawalWithSms = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        id: z.string().uuid(),
        action: z.enum(["approve", "reject", "investigate"]),
        note: z.string().max(1000).nullable(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await requireSmsAdmin(context);
    const { data: result, error } = await context.supabase.rpc("admin_withdrawal_action", {
      _withdrawal_id: data.id,
      _action: data.action,
      ...(data.note ? { _note: data.note } : {}),
    });
    if (error) throw error;
    const { dispatchPaymentSms } = await import("./sms.server");
    await dispatchPaymentSms({ withdrawalId: data.id });
    return result;
  });
