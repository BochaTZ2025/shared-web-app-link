import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ablinerSign } from "@/lib/abliner-sign";
import {
  ablinerDepositDetails,
  gatewayEnabled,
  requireGatewayEnabled,
} from "@/lib/payment-routing";

const API = "https://abliner.net/api/v1";

/** Starts an Abliner deposit for Uganda or Tanzania Airtel/Yas/Halotel; only a verified webhook credits the wallet. */
export const startAblinerDeposit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { amount: number; phone: string; origin: string }) => {
    const amount = Math.floor(Number(d.amount));
    if (!Number.isFinite(amount) || amount <= 0)
      throw new Error("Weka kiasi sahihi / Enter a valid amount");
    return { amount, phone: String(d.phone ?? ""), origin: new URL(d.origin).origin };
  })
  .handler(async ({ data, context }) => {
    const payment = ablinerDepositDetails(context.claims["email"], data.phone);
    if (!payment)
      throw new Error("Abliner ni kwa Airtel, Yas na Halotel za Tanzania pamoja na Uganda.");
    const { country, phone, currency } = payment;
    const countryName = country === "UG" ? "Uganda" : "Tanzania";
    const { data: lim, error: limitError } = await context.supabase.rpc("my_limits");
    const limits = (Array.isArray(lim) ? lim[0] : lim) as {
      country?: string;
      currency?: string;
      enabled?: boolean;
      min_deposit?: number;
      max_deposit?: number;
    } | null;
    if (limitError || !limits || limits.country !== country || limits.currency !== currency)
      throw new Error(`Mipaka ya malipo ya ${countryName} haipatikani.`);
    if (!limits.enabled) throw new Error(`Malipo ya ${countryName} yamesitishwa kwa sasa.`);
    if (data.amount < Number(limits.min_deposit) || data.amount > Number(limits.max_deposit)) {
      throw new Error(
        `Kiasi cha kuweka ni ${currency} ${Number(limits.min_deposit).toLocaleString()} - ${Number(limits.max_deposit).toLocaleString()}`,
      );
    }
    const key = process.env["ABLINER_API_KEY"];
    const secret = process.env["ABLINER_WEBHOOK_SECRET"];
    if (!key || !secret)
      throw new Error("Malipo ya Abliner hayajawekwa kikamilifu. Wasiliana na msaada.");
    const { data: prof } = await context.supabase
      .from("profiles")
      .select("status")
      .eq("id", context.userId)
      .single();
    if (prof?.status !== "active") throw new Error("Akaunti imesimamishwa");
    const { data: st, error: settingsError } = await context.supabase
      .from("site_settings")
      .select("payment_settings")
      .eq("id", 1)
      .single();
    if (settingsError || !st) throw new Error("Mipangilio ya malipo haipatikani.");
    if (country === "TZ" && gatewayEnabled(st.payment_settings, "TAIFAPAY"))
      throw new Error("Deposit mpya za Tanzania zinatumia TaifaPay.");
    requireGatewayEnabled(st.payment_settings, "ABLINER");

    const reference = `SWD-${crypto.randomUUID()}`;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error: txErr } = await supabaseAdmin.from("transactions").insert({
      user_id: context.userId,
      type: "deposit",
      amount: data.amount,
      status: "pending",
      reference,
      provider: "ABLINER",
      phone,
      note: `Abliner ${country} ${currency} deposit`,
    });
    if (txErr) throw new Error("Imeshindikana kuanzisha malipo");

    const body = JSON.stringify({
      amount: data.amount,
      method: "mobile",
      currency,
      callback_url: `${data.origin}/api/public/abliner-webhook`,
      phone,
      reference,
    });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const headers: Record<string, string> = {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      "Idempotency-Key": reference,
      "x-abliner-timestamp": timestamp,
      "x-abliner-signature": await ablinerSign(secret, `${timestamp}.${body}`),
    };
    const res = await fetch(`${API}/deposits`, {
      method: "POST",
      headers,
      body,
      signal: AbortSignal.timeout(20000),
    });
    const json = (await res.json().catch(() => null)) as {
      status?: string;
      message?: string;
      data?: Record<string, unknown>;
    } | null;
    if (!res.ok || !json || json.status === "error") {
      // A timeout can have an uncertain outcome; retain pending for support reconciliation instead of inviting a duplicate charge.
      await supabaseAdmin
        .from("transactions")
        .update({ note: json?.message ?? `Abliner response requires review (HTTP ${res.status})` })
        .eq("reference", reference);
      throw new Error("Malipo hayakuthibitishwa. Kagua miamala kabla ya kujaribu tena.");
    }
    const response = (json.data ?? json) as { payment_url?: string; reference?: string };
    return { reference, paymentUrl: response.payment_url ?? null };
  });
