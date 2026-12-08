import { createFileRoute } from "@tanstack/react-router";
import { ablinerSign, safeEqual, PAID, FAILED } from "@/lib/abliner-sign";

export const Route = createFileRoute("/api/public/abliner-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["ABLINER_WEBHOOK_SECRET"];
        if (!secret) return Response.json({ ok: false, error: "not configured" }, { status: 503 });
        const raw = await request.text();
        const sig = request.headers.get("x-webhook-signature") ?? "";
        const ts = request.headers.get("x-webhook-timestamp") ?? "";
        if (!sig || !ts)
          return Response.json({ ok: false, error: "missing signature" }, { status: 401 });
        const age = Math.abs(Date.now() / 1000 - Number(ts));
        if (!Number.isFinite(age) || age > 600)
          return Response.json({ ok: false, error: "stale" }, { status: 401 });
        const calc = await ablinerSign(secret, `${ts}.${raw}`);
        if (!safeEqual(calc, sig.toLowerCase()))
          return Response.json({ ok: false, error: "invalid signature" }, { status: 401 });

        let payload: Record<string, unknown>;
        try {
          payload = JSON.parse(raw);
        } catch {
          return Response.json({ ok: false }, { status: 400 });
        }
        const data = (
          payload["data"] && typeof payload["data"] === "object" ? payload["data"] : payload
        ) as Record<string, unknown>;
        const ref = String(data["customer_reference"] ?? data["reference"] ?? "");
        const status = String(data["status"] ?? "").toLowerCase();
        const paid = PAID.includes(status);
        if (!paid && !FAILED.includes(status)) return Response.json({ ok: true, pending: true });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        if (ref.startsWith("SWW-")) {
          const { data: r, error: e } = await supabaseAdmin.rpc("withdrawal_gateway_update", {
            _ref: ref,
            _state: paid ? "successful" : "failed",
            _provider_ref: String(data["id"] ?? ""),
            _error: String(data["message"] ?? data["failure_reason"] ?? status),
            _payload: payload as never,
          });
          if (e) return Response.json({ ok: false }, { status: 500 });
          const { dispatchPaymentSms } = await import("@/lib/sms.server");
          const { data: withdrawal } = await supabaseAdmin
            .from("withdrawals")
            .select("transaction_id")
            .eq("payout_reference", ref)
            .maybeSingle();
          if (withdrawal) await dispatchPaymentSms({ transactionId: withdrawal.transaction_id });
          return Response.json({ ok: true, result: r });
        }
        if (!ref.startsWith("SWD-")) return Response.json({ ok: true });
        const { data: result, error } = await supabaseAdmin.rpc("abliner_settle_deposit", {
          _ref: ref,
          _paid: paid,
          _provider_ref: String(data["id"] ?? data["transaction_reference"] ?? ""),
          _payload: payload as never,
        });
        if (error) return Response.json({ ok: false }, { status: 500 });
        const { dispatchPaymentSms } = await import("@/lib/sms.server");
        await dispatchPaymentSms({ reference: ref });
        return Response.json({ ok: true, result });
      },
    },
  },
});
