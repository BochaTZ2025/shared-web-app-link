import { createFileRoute } from "@tanstack/react-router";
import { sonicWebhook, validSonicSignature } from "@/lib/sonicpesa";

export const Route = createFileRoute("/api/public/sonicpesa-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["SONICPESA_API_SECRET"];
        if (!secret) return Response.json({ ok: false }, { status: 503 });
        const raw = await request.text();
        if (raw.length > 32768) return Response.json({ ok: false }, { status: 413 });
        if (
          !(await validSonicSignature(
            secret,
            raw,
            request.headers.get("X-SonicPesa-Signature") ?? "",
          ))
        )
          return Response.json({ ok: false }, { status: 401 });
        let input: unknown;
        try {
          input = JSON.parse(raw);
        } catch {
          return Response.json({ ok: false }, { status: 400 });
        }
        const parsed = sonicWebhook.safeParse(input);
        if (!parsed.success) return Response.json({ ok: false }, { status: 400 });
        const { event, data } = parsed.data;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        if (event === "payment.success" && data.order_id && data.transid && data.currency) {
          const { data: result, error } = await supabaseAdmin.rpc("sonicpesa_settle_deposit", {
            _order_id: data.order_id,
            _amount: data.amount,
            _currency: data.currency,
            _provider_ref: data.transid,
            _payload: parsed.data as never,
          });
          if (error || result === "not_found") return Response.json({ ok: false }, { status: 503 });
          const { dispatchPaymentSms } = await import("@/lib/sms.server");
          await dispatchPaymentSms({ gatewayOrderId: data.order_id });
        } else if (event === "payout.success" && data.withdrawal_id) {
          const { data: result, error } = await supabaseAdmin.rpc("sonicpesa_settle_payout", {
            _withdrawal_id: data.withdrawal_id,
            _amount: data.amount,
            _payload: parsed.data as never,
          });
          if (error || result === "not_found") return Response.json({ ok: false }, { status: 503 });
          const { dispatchPaymentSms } = await import("@/lib/sms.server");
          await dispatchPaymentSms({ withdrawalProviderRef: data.withdrawal_id });
        }
        return Response.json({ ok: true });
      },
    },
  },
});
