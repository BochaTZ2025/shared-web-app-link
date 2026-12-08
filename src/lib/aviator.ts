export type AviatorPhase = "idle" | "flying" | "cashed" | "crashed";
export type AviatorStatus = {
  status: string;
  multiplier?: number;
  cashout_multiplier?: number;
  payout?: number;
  crash_point?: number;
};

export function cashoutResult(status: AviatorStatus) {
  return {
    payout: Number(status.payout ?? 0),
    at: Number(status.multiplier ?? status.cashout_multiplier ?? 1),
  };
}

export function validAviatorStake(stake: number, min: number, max: number, balance: number) {
  return Number.isFinite(stake) && stake >= min && stake <= max && stake <= balance;
}

export function canStartAviatorStake(
  stake: number,
  min: number,
  max: number,
  balance: number,
  activeRound: boolean,
  busy: boolean,
) {
  return !activeRound && !busy && validAviatorStake(stake, min, max, balance);
}
