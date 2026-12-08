import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Legacy entry point retained so old clients fail closed; all new TrivaPesa collections are disabled. */
export const startTrivaDeposit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        amount: z.number().int().positive().max(100_000_000),
        phone: z.string().min(9).max(16),
      })
      .parse(input),
  )
  .handler(async () => {
    throw new Error(
      "TrivaPesa imezimwa kwa malipo mapya. Uganda na Tanzania Airtel/Yas/Halotel tumia Abliner; Tanzania Vodacom tumia SonicPesa.",
    );
  });

/** Checks a historical pending TrivaPesa deposit and settles it once confirmed. */
export const checkTrivaDeposit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: tx, error } = await context.supabase
      .from("transactions")
      .select("id,status,reference,gateway_order_id")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .eq("provider", "TRIVAPESA")
      .eq("type", "deposit")
      .single();
    if (error || !tx) throw new Error("Ombi halipatikani");
    if (tx.status !== "pending") return { status: tx.status };
    if (!tx.gateway_order_id) return { status: "pending" };
    const { trivaRequest, settleTrivaDeposit } = await import("./trivapesa.server");
    const r = await trivaRequest(`/transactions/${encodeURIComponent(tx.gateway_order_id)}`);
    if (r.external_id !== tx.reference) throw new Error("Malipo yanahitaji kukaguliwa na msaada.");
    const result = await settleTrivaDeposit(r, r);
    return {
      status: result === "credited" ? "successful" : result === "failed" ? "failed" : "pending",
    };
  });
