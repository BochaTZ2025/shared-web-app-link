import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { sonicId, sonicPhone } from "./sonicpesa";
import { sonicRequest } from "./sonicpesa.server";
import { gatewayEnabled, requireGatewayEnabled, sonicpesaAllowed } from "@/lib/payment-routing";
import { sonicCustomer } from "@/lib/sonic-customer";
import { reconcileSonicDeposit } from "./sonic-reconcile.server";

export const startSonicDeposit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ amount: z.number().int().min(1000).max(5_000_000), phone: sonicPhone }).parse(input),
  )
  .handler(async ({ data, context }) => {
    if (!sonicpesaAllowed(context.claims["email"], data.phone))
      throw new Error("SonicPesa ni kwa malipo ya Vodacom ya Tanzania tu.");
    if (!process.env["SONICPESA_API_KEY"] || !process.env["SONICPESA_API_SECRET"])
      throw new Error("Malipo ya SonicPesa hayajawekwa");
    const { data: settings, error: settingsError } = await context.supabase
      .from("site_settings")
      .select("payment_settings")
      .eq("id", 1)
      .single();
    if (settingsError) throw new Error("Mipaka ya malipo haipatikani.");
    if (gatewayEnabled(settings.payment_settings, "TAIFAPAY"))
      throw new Error("Deposit mpya za Tanzania zinatumia TaifaPay.");
    requireGatewayEnabled(settings.payment_settings, "SONICPESA");
    const limits = (settings.payment_settings ?? {}) as {
      min_deposit?: number;
      max_deposit?: number;
    };
    if (
      data.amount < Number(limits.min_deposit ?? 65000) ||
      data.amount > Number(limits.max_deposit ?? 5000000)
    )
      throw new Error("Kiasi hakipo ndani ya mipaka ya kuweka pesa.");
    const { data: profile, error: profileError } = await context.supabase
      .from("profiles")
      .select("full_name,email,status")
      .eq("id", context.userId)
      .single();
    if (profileError || profile?.status !== "active")
      throw new Error("Akaunti haipatikani au imesimamishwa");
    const customer = sonicCustomer(profile, context.claims["email"]);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const reference = `SWD-${crypto.randomUUID()}`;
    const { data: tx, error } = await supabaseAdmin
      .from("transactions")
      .insert({
        user_id: context.userId,
        type: "deposit",
        amount: data.amount,
        status: "pending",
        reference,
        provider: "SONICPESA",
        phone: data.phone,
        note: "SonicPesa mobile money deposit",
      })
      .select("id")
      .single();
    if (error || !tx) throw new Error("Imeshindikana kuanzisha malipo");
    try {
      const result = await sonicRequest("/payment/create_order", {
        ...customer,
        buyer_phone: data.phone,
        amount: data.amount,
        currency: "TZS",
      });
      const orderId = sonicId.parse(result["order_id"]);
      const { error: saveError } = await supabaseAdmin
        .from("transactions")
        .update({ gateway_order_id: orderId, updated_at: new Date().toISOString() })
        .eq("id", tx.id);
      if (saveError)
        throw new Error(
          "Ombi limetumwa lakini halijahifadhiwa. Wasiliana na msaada; usilipe tena.",
        );
      return { reference, orderId };
    } catch {
      // Timeout is ambiguous: never mark failed or claim it is safe to resubmit.
      await supabaseAdmin
        .from("transactions")
        .update({ note: "SonicPesa response uncertain — support reconciliation required" })
        .eq("id", tx.id);
      throw new Error(
        "Jibu la SonicPesa halijathibitishwa. Kagua simu na miamala; usitume ombi tena kabla ya msaada kukagua.",
      );
    }
  });

export const checkSonicDeposit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: tx, error } = await context.supabase
      .from("transactions")
      .select("id,status,gateway_order_id,amount")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .eq("provider", "SONICPESA")
      .eq("type", "deposit")
      .single();
    if (error || !tx?.gateway_order_id) throw new Error("Ombi halipatikani; wasiliana na msaada");
    if (tx.status !== "pending") return { status: tx.status };
    return reconcileSonicDeposit({
      gateway_order_id: tx.gateway_order_id,
      amount: Number(tx.amount),
    });
  });

export const reconcileSonicDeposits = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ admin: z.boolean().default(false) }).parse(input))
  .handler(async ({ data, context }) => {
    if (data.admin) {
      const { data: allowed, error } = await context.supabase.rpc("has_role", {
        _user_id: context.userId,
        _role: "admin",
      });
      if (error || !allowed) throw new Error("Huna ruhusa.");
    }
    let query = context.supabase
      .from("transactions")
      .select("id,gateway_order_id,amount")
      .eq("provider", "SONICPESA")
      .eq("type", "deposit")
      .eq("status", "pending")
      .not("gateway_order_id", "is", null)
      .order("updated_at")
      .limit(10);
    if (!data.admin) query = query.eq("user_id", context.userId);
    const { data: rows, error } = await query;
    if (error) throw new Error("Maombi ya malipo hayapatikani.");
    let confirmed = 0;
    let review = 0;
    // Bounded batches: one uncertain order must not prevent another customer's settlement.
    for (let offset = 0; offset < (rows?.length ?? 0); offset += 5) {
      const batch = (rows ?? []).slice(offset, offset + 5);
      const results = await Promise.allSettled(
        batch.map(async (tx) => {
          if (!tx.gateway_order_id) return { status: "pending" };
          return reconcileSonicDeposit({
            gateway_order_id: tx.gateway_order_id,
            amount: Number(tx.amount),
          });
        }),
      );
      for (const result of results) {
        if (result.status === "rejected") review++;
        else if (result.value.status === "successful") confirmed++;
      }
    }
    return { confirmed, review };
  });
