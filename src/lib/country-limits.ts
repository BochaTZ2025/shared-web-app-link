export type CountryLimit = {
  enabled: boolean;
  min_stake: number;
  max_stake: number;
  min_deposit: number;
  max_deposit: number;
  min_withdrawal: number;
  max_withdrawal: number;
};

export const LIMIT_FIELDS = [
  ["min_stake", "Dau la chini"],
  ["max_stake", "Dau la juu"],
  ["min_deposit", "Kuweka chini"],
  ["max_deposit", "Kuweka juu"],
  ["min_withdrawal", "Kutoa chini"],
  ["max_withdrawal", "Kutoa juu"],
] as const;

/** Returns an error message when any country's minimum is missing or above its maximum. */
export function validateCountryLimits(limits: Record<string, CountryLimit>): string | null {
  for (const [code, l] of Object.entries(limits)) {
    const pairs: [number, number, string][] = [
      [l.min_stake, l.max_stake, "dau"],
      [l.min_deposit, l.max_deposit, "kuweka"],
      [l.min_withdrawal, l.max_withdrawal, "kutoa"],
    ];
    for (const [min, max, name] of pairs) {
      if (!(min > 0) || !(max >= min)) return `${code}: mipaka ya ${name} si sahihi`;
    }
  }
  return null;
}
