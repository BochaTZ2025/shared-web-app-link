import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ablinerSign } from "@/lib/abliner-sign";
import { ablinerPayoutCurrency } from "@/lib/payment-routing";

const API = "https://abliner.net/api/v1";

async function requireAdmin(ctx: { supabase: any; userId: string }) {
  const { data } = await ctx.supabase.rpc("has_role", { _user_id: ctx.userId, _role: "admin" });
  if (!data) throw new Error("Not authorized");
}

/** Marks only an existing agent as a demo account after verifying the caller is an admin. */
export const setAgentDemo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { userId: string; isDemo: boolean }) => {
    if (!/^[0-9a-f-]{36}$/i.test(String(d?.userId)) || typeof d?.isDemo !== "boolean")
      throw new Error("Taarifa za demo si sahihi");
    return { userId: d.userId, isDemo: d.isDemo };
  })
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.rpc("admin_set_agent_demo", {
      _user_id: data.userId,
      _is_demo: data.isDemo,
      _actor_id: context.userId,
    });
    if (error) throw error;
    return { isDemo: data.isDemo };
  });

/** Sends an approved withdrawal to the payment gateway. Marked successful only by the verified callback. */
export const sendWithdrawalPayout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => {
    if (!/^[0-9a-f-]{36}$/i.test(String(d?.id))) throw new Error("Invalid id");
    return { id: d.id, origin: "" };
  })
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: w } = await supabaseAdmin
      .from("withdrawals")
      .select("*")
      .eq("id", data.id)
      .single();
    if (!w || w.status !== "approved" || !w.payout_reference)
      throw new Error("Withdrawal must be approved first");
    const { data: prof } = await supabaseAdmin
      .from("profiles")
      .select("full_name,country")
      .eq("id", w.user_id)
      .single();
    const accountName = prof?.full_name ?? "WinPari customer";

    // Historical TrivaPesa requests remain settleable; no new request can select this provider.
    if (w.provider === "TrivaPesa") {
      const { countryFromPhone } = await import("@/lib/countries");
      const { isTrivaCountry, TRIVA_SLUG } = await import("@/lib/trivapesa");
      const { trivaRequest } = await import("@/lib/trivapesa.server");
      const country = countryFromPhone(String(w.phone));
      if (!isTrivaCountry(country))
        throw new Error("TrivaPesa ni kwa miamala ya zamani ya Kenya, Uganda na Rwanda tu.");
      await supabaseAdmin
        .from("withdrawals")
        .update({ gateway_provider: "TRIVAPESA" })
        .eq("id", w.id);
      let r;
      try {
        r = await trivaRequest(
          `/payouts/${TRIVA_SLUG[country]}`,
          {
            amount: Math.floor(Number(w.amount)),
            phone: String(w.phone).replace(/\D/g, ""),
            account_name: accountName,
            external_id: w.payout_reference,
          },
          w.payout_reference,
        );
      } catch (e) {
        throw new Error(e instanceof Error ? e.message : "TrivaPesa haikujibu. Jaribu tena.");
      }
      await supabaseAdmin.rpc("withdrawal_gateway_update", {
        _ref: w.payout_reference,
        _state: "processing",
        _provider_ref: String(r.reference ?? ""),
        _error: "",
        _payload: r as never,
      });
      return { status: "processing" };
    }

    if (w.provider === "M-Pesa") {
      const { detectNetwork } = await import("@/lib/network");
      if (prof?.country !== "TZ" || detectNetwork(String(w.phone))?.id !== "voda")
        throw new Error("SonicPesa ni kwa Tanzania Vodacom pekee.");
      const { data: begun, error: beginError } = await supabaseAdmin.rpc("sonicpesa_begin_payout", {
        _id: w.id,
      });
      if (beginError || !begun)
        throw new Error("Withdrawal tayari inashughulikiwa au haijakubaliwa.");
      const { sonicRequest } = await import("@/lib/sonicpesa.server");
      let result: Record<string, unknown>;
      try {
        result = await sonicRequest(
          "/payouts/create",
          {
            amount: Math.floor(Number(w.amount)),
            method: "M-Pesa",
            account_number: String(w.phone).replace(/\D/g, ""),
            account_name: accountName,
          },
          true,
        );
      } catch {
        // The request is locked as processing before sending. Never retry an uncertain payout automatically.
        await supabaseAdmin
          .from("withdrawals")
          .update({
            last_error: "SonicPesa response uncertain; provider review required before any retry",
          })
          .eq("id", w.id);
        throw new Error(
          "Jibu la SonicPesa halijathibitishwa. Ombi limefungwa ili pesa isitumwe mara mbili; linaahitaji ukaguzi.",
        );
      }
      const providerRef = String(result["withdrawal_id"] ?? "");
      if (providerRef)
        await supabaseAdmin
          .from("withdrawals")
          .update({ provider_ref: providerRef, last_error: null })
          .eq("id", w.id);
      return { status: "processing" };
    }

    if (w.provider !== "ABLINER")
      throw new Error("Njia hii ya withdrawal hairuhusiwi kwa malipo mapya.");
    const currency = ablinerPayoutCurrency(prof?.country, String(w.phone));
    const key = process.env["ABLINER_API_KEY"];
    const secret = process.env["ABLINER_WEBHOOK_SECRET"];
    if (!key || !secret) throw new Error("Funguo za Abliner hazijawekwa kikamilifu.");
    const origin = new URL(process.env["PUBLIC_SITE_URL"] ?? "https://winpari.live").origin;
    const recipient = String(w.phone).replace(/\D/g, "");
    const body = JSON.stringify({
      amount: Math.floor(Number(w.amount)),
      method: "mobile",
      currency,
      recipient,
      reference: w.payout_reference,
      callback_url: `${origin}/api/public/abliner-webhook`,
    });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const headers: Record<string, string> = {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      "Idempotency-Key": w.payout_reference,
      "x-abliner-timestamp": timestamp,
      "x-abliner-signature": await ablinerSign(secret, `${timestamp}.${body}`),
    };
    await supabaseAdmin.from("withdrawals").update({ gateway_provider: "ABLINER" }).eq("id", w.id);
    let res: Response;
    try {
      res = await fetch(`${API}/withdrawals`, {
        method: "POST",
        headers,
        body,
        signal: AbortSignal.timeout(20000),
      });
    } catch (e) {
      console.error("payout network error", e);
      throw new Error("Abliner haikujibu. Jaribu tena — ombi litatumia reference yake yenyewe.");
    }
    const json = (await res.json().catch(() => null)) as {
      status?: string;
      message?: string;
      data?: { id?: string };
    } | null;
    if (!res.ok || !json || json.status === "error") {
      await supabaseAdmin.rpc("withdrawal_gateway_update", {
        _ref: w.payout_reference,
        _state: "failed",
        _provider_ref: "",
        _error: json?.message ?? `HTTP ${res.status}`,
        _payload: (json ?? {}) as never,
      });
      throw new Error(json?.message ?? `Abliner error ${res.status}`);
    }
    await supabaseAdmin.rpc("withdrawal_gateway_update", {
      _ref: w.payout_reference,
      _state: "processing",
      _provider_ref: String(json.data?.id ?? ""),
      _error: "",
      _payload: json as never,
    });
    return { status: "processing" };
  });

/** Admin-only: live Abliner wallet balance — also verifies the configured API key works. */
export const ablinerBalance = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAdmin(context);
    const key = process.env["ABLINER_API_KEY"];
    if (!key) throw new Error("Payment gateway key missing");
    const res = await fetch(`${API}/balance`, {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      signal: AbortSignal.timeout(15000),
    });
    const json = (await res.json().catch(() => null)) as {
      status?: string;
      message?: string;
      data?: { balance?: number; currency?: string; balances?: Record<string, number> };
    } | null;
    if (!res.ok || !json || json.status === "error") {
      throw new Error(json?.message ?? `Abliner API error ${res.status}`);
    }
    return {
      balance: Number(json.data?.balance ?? 0),
      currency: String(json.data?.currency ?? "TZS"),
      balances: json.data?.balances ?? {},
    };
  });

/** Reports gateway health for the admin dashboard (no secrets returned). */
export const integrationHealth = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAdmin(context);
    return {
      payments: {
        apiKey: !!process.env["ABLINER_API_KEY"] && !!process.env["SONICPESA_API_KEY"],
        webhookSecret:
          !!process.env["ABLINER_WEBHOOK_SECRET"] && !!process.env["SONICPESA_API_SECRET"],
      },
      football: {
        apiKey: !!process.env["UDC_APIFOOTBALL_API_KEY"] || !!process.env["API_FOOTBALL_KEY"],
      },
      aviator: { connected: false, reason: "No licensed provider credentials configured" },
    };
  });

/** Admin-triggered football sync (full = fixtures + odds + live). */
export const adminFootballSync = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { full: boolean }) => ({ full: !!d?.full }))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const { runFootballSync } = await import("@/lib/football.server");
    const r = await runFootballSync({ fixtures: data.full });
    return {
      upserted: r.upserted,
      updated: r.updated,
      settled: r.settled,
      flagged: r.flagged,
      odds: r.odds,
      requests: r.requests,
      errors: r.errors.slice(0, 5),
    };
  });
