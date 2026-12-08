import { supabase } from "@/integrations/supabase/client";

export const BET_SELECT =
  "id, bet_code, bet_type, status, stake, total_odds, legs_count, gross_win, win_bonus, bonus_pct, tax, tax_rate, final_payout, payout, placed_at, settled_at, bet_legs(id, price, selection_label, market_name, match_label, result, matches(kickoff_at, status, home_score, away_score, leagues(name)))";

export async function fetchBet(id: string) {
  const { data, error } = await supabase.from("bets").select(BET_SELECT).eq("id", id).single();
  if (error) throw error;
  return data;
}
export type BetRow = Awaited<ReturnType<typeof fetchBet>>;

export const STATUS_DOT: Record<string, string> = {
  won: "🟢",
  lost: "🔴",
  pending: "🟡",
  void: "⚪",
};
