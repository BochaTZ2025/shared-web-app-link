import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { normalizeCountryPhone } from "./countries";
import { taifaPaymentSchema, verifyTaifaPayment } from "./taifapay";

export const startTaifaDeposit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        amount: z.number().positive().finite(),
        phone: z.string().min(9).max(25),
        requestId: z.string().uuid(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: profile, error: profileError } = await context.supabase
      .from("profiles")
      .select("country,status,full_name")
      .eq("id", context.userId)
      .single();
    if (profileError || !profile || profile.country !== "TZ" || profile.status !== "active")
      throw new Error("TaifaPay inapatikana kwa deposit za Tanzania pekee kwa sasa.");
    const phone = normalizeCountryPhone(data.phone, "TZ");
    if (!phone) throw new Error("Weka namba sahihi ya Tanzania.");
    const { taifaRequest } = await import("./taifapay.server");
    if (!process.env["UDC_TAIFAPAY_API_KEY"] || !process.env["LOVABLE_API_KEY"])
      throw new Error("TaifaPay haijaunganishwa.");
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data: started, error } = await db.rpc("taifapay_begin_deposit", {
      _user_id: context.userId,
      _amount: data.amount,
      _phone: phone,
      _request_id: data.requestId,
    });
    if (error) throw new Error(error.message);
    const tx = z
      .object({ id: z.string().uuid(), reference: z.string(), created: z.boolean() })
      .parse(started);
    if (!tx.created) return { reference: tx.reference, paymentUrl: null, recovered: true };
    try {
      const payment = taifaPaymentSchema.parse(
        await taifaRequest("/payments", {
          amount: data.amount,
          phone,
          customer_name: profile.full_name?.trim() || "WinPari customer",
          external_id: tx.reference,
        }),
      );
      verifyTaifaPayment(payment, {
        reference: tx.reference,
        amount: data.amount,
        phone,
        gateway_order_id: payment.reference,
      });
      const { error: saveError } = await db
        .from("transactions")
        .update({ gateway_order_id: payment.reference, note: "TaifaPay mobile deposit" })
        .eq("id", tx.id)
        .is("gateway_order_id", null);
      if (saveError) throw saveError;
      return { reference: tx.reference, paymentUrl: null, recovered: false };
    } catch {
      await db
        .from("transactions")
        .update({
          note: "TaifaPay response uncertain; reconcile the existing request before resubmitting",
        })
        .eq("id", tx.id);
      throw new Error(
        "Ombi la TaifaPay halijathibitishwa. Kagua simu na historia ya malipo; usitume ombi jipya bado.",
      );
    }
  });

export const reconcileTaifaDeposits = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ admin: z.boolean().default(false) }).parse(input))
  .handler(async ({ data, context }) => {
    if (data.admin) {
      const { data: allowed, error } = await context.supabase.rpc("has_role", {
        _user_id: context.userId,
        _role: "admin",
      });
      if (error || !allowed) throw new Error("Admin pekee.");
    }
    let query = context.supabase
      .from("transactions")
      .select("id,reference,amount,phone,gateway_order_id")
      .eq("provider", "TAIFAPAY")
      .eq("type", "deposit")
      .eq("status", "pending")
      .order("updated_at")
      .limit(10);
    if (!data.admin) query = query.eq("user_id", context.userId);
    const { data: rows, error } = await query;
    if (error) throw new Error("Historia ya TaifaPay haipatikani.");
    const { reconcileTaifaDeposit } = await import("./taifapay.server");
    let confirmed = 0;
    let review = 0;
    for (let offset = 0; offset < (rows?.length ?? 0); offset += 5) {
      const results = await Promise.allSettled(
        (rows ?? []).slice(offset, offset + 5).map((row) => reconcileTaifaDeposit(row)),
      );
      for (const result of results) {
        if (result.status === "rejected") review++;
        else if (result.value.status === "successful") confirmed++;
      }
    }
    return { confirmed, review };
  });
