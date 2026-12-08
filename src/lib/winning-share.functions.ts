import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

export const winningReceiptSchema = z.object({
  bet_code: z.string().nullable(),
  status: z.literal("won"),
  stake: z.number(),
  total_odds: z.number(),
  legs_count: z.number(),
  gross_win: z.number(),
  win_bonus: z.number(),
  bonus_pct: z.number(),
  tax: z.number(),
  tax_rate: z.number(),
  payout: z.number(),
  settled_at: z.string().nullable(),
  placed_at: z.string().optional(),
  legs: z.array(
    z.object({
      match_label: z.string(),
      market_name: z.string(),
      selection_label: z.string(),
      price: z.number(),
      result: z.string(),
      home_score: z.number().nullable(),
      away_score: z.number().nullable(),
    }),
  ),
});

export const getWinningReceipt = createServerFn({ method: "GET" })
  .inputValidator((data: { token: string }) => ({ token: z.string().uuid().parse(data.token) }))
  .handler(async ({ data }) => {
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
    const url = process.env["SUPABASE_URL"];
    if (!key || !url) throw new Error("Receipt unavailable");
    const client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) => {
          const headers = new Headers(init?.headers);
          if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`)
            headers.delete("Authorization");
          headers.set("apikey", key);
          return fetch(input, { ...init, headers });
        },
      },
    });
    const result = await client.rpc("get_winning_receipt_share", { _token: data.token });
    if (result.error) throw new Error("Receipt unavailable");
    return result.data ? winningReceiptSchema.parse(result.data) : null;
  });
