import type { PayoutConfig, BonusRule } from "@/lib/payout";
type S =
  | {
      tax_rate?: number | string;
      tax_include_bonus?: boolean;
      bonus_min_odds?: number | string;
      bonus_rules?: unknown;
      max_payout?: number | string;
    }
  | null
  | undefined;
export function payoutConfigFrom(s: S): PayoutConfig {
  return {
    tax_rate: Number(s?.tax_rate ?? 0),
    tax_include_bonus: s?.tax_include_bonus ?? true,
    bonus_min_odds: Number(s?.bonus_min_odds ?? 1.2),
    bonus_rules: Array.isArray(s?.bonus_rules) ? (s!.bonus_rules as BonusRule[]) : [],
    max_payout: s?.max_payout != null ? Number(s.max_payout) : null,
  };
}
export const tsh = (n: number | string | null | undefined) =>
  Number(n ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
