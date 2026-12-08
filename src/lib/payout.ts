/** Mirrors public.calc_payout on the server. Display only — the server recalculates on placement and settlement. */
export type BonusRule = { legs: number; pct: number };
export type PayoutConfig = {
  tax_rate: number;
  tax_include_bonus: boolean;
  bonus_min_odds: number;
  bonus_rules: BonusRule[];
  max_payout?: number | null;
};
export type Payout = {
  totalOdds: number;
  gross: number;
  net: number;
  bonusPct: number;
  bonus: number;
  taxable: number;
  taxRate: number;
  tax: number;
  payout: number;
  qualifyingLegs: number;
  nextRule: BonusRule | null;
};
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function calcPayout(stake: number, prices: number[], cfg: PayoutConfig): Payout {
  const odds = prices.reduce((a, p) => a * p, 1);
  const qual = prices.filter((p) => p >= cfg.bonus_min_odds).length;
  const rules = [...(cfg.bonus_rules ?? [])].sort((a, b) => a.legs - b.legs);
  const bonusPct =
    qual > 0 ? rules.filter((r) => r.legs <= qual).reduce((m, r) => Math.max(m, r.pct), 0) : 0;
  const s = Math.max(0, stake || 0);
  const gross = r2(s * odds);
  const net = Math.max(gross - s, 0);
  const bonus = r2((net * bonusPct) / 100);
  const taxable = net + (cfg.tax_include_bonus ? bonus : 0);
  const tax = r2((taxable * cfg.tax_rate) / 100);
  const payout = r2(Math.min(gross + bonus - tax, cfg.max_payout ?? Infinity));
  return {
    totalOdds: r2(odds),
    gross,
    net: r2(net),
    bonusPct,
    bonus,
    taxable: r2(taxable),
    taxRate: cfg.tax_rate,
    tax,
    payout,
    qualifyingLegs: qual,
    nextRule: rules.find((r) => r.legs > qual) ?? null,
  };
}
