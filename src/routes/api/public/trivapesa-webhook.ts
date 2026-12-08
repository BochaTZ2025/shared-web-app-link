import { createFileRoute } from "@tanstack/react-router";
import { verifyTrivaSignature, type TrivaTx } from "@/lib/trivapesa";

export const Route = createFileRoute("/api/public/trivapesa-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["TRIVAPESA_WEBHOOK_SECRET"];
        if (!secret) return Response.json({ ok: false, error: "not configured" }, { status: 503 });
        const raw = await request.text();
        const sig =
          request.headers.get("x-trivapesa-signature") ??
          request.headers.get("x-trivapay-signature") ??
          "";
        if (!sig || !(await verifyTrivaSignature(secret, raw, sig)))
          return Response.json({ ok: false, error: "invalid signature" }, { status: 401 });
        let payload: { event?: string; data?: TrivaTx };
        try {
          payload = JSON.parse(raw);
        } catch {
          return Response.json({ ok: false }, { status: 400 });
        }
        const event = String(payload.event ?? "");
        const tx = payload.data ?? {};
        const ref = String(tx.external_id ?? "");
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        if (event.startsWith("collection.")) {
          if (!ref.startsWith("JCD-")) return Response.json({ ok: true });
          const { settleTrivaDeposit } = await import("@/lib/trivapesa.server");
          try {
            const result = await settleTrivaDeposit(tx, payload);
            const { dispatchPaymentSms } = await import("@/lib/sms.server");
            await dispatchPaymentSms({ reference: ref });
            return Response.json({ ok: true, result });
          } catch {
            return Response.json({ ok: false }, { status: 500 });
          }
        }
        if (event === "payout.success" || event === "payout.failed") {
          const { data: w } = await supabaseAdmin
            .from("withdrawals")
            .select("amount,gateway_provider")
            .eq("payout_reference", ref)
            .maybeSingle();
          if (!w || w.gateway_provider !== "TRIVAPESA") return Response.json({ ok: true });
          if (event === "payout.success" && Number(tx.amount) !== Number(w.amount))
            return Response.json({ ok: false, error: "amount mismatch" }, { status: 400 });
          const { data: r, error } = await supabaseAdmin.rpc("withdrawal_gateway_update", {
            _ref: ref,
            _state: event === "payout.success" ? "successful" : "failed",
            _provider_ref: String(tx.reference ?? ""),
            _error: String(tx.failure?.reason ?? "failed"),
            _payload: payload as never,
          });
          if (error) return Response.json({ ok: false }, { status: 500 });
          const { data: withdrawal } = await supabaseAdmin
            .from("withdrawals")
            .select("transaction_id")
            .eq("payout_reference", ref)
            .maybeSingle();
          const { dispatchPaymentSms } = await import("@/lib/sms.server");
          if (withdrawal) await dispatchPaymentSms({ transactionId: withdrawal.transaction_id });
          return Response.json({ ok: true, result: r });
        }
        return Response.json({ ok: true });
      },
    },
  },
});
