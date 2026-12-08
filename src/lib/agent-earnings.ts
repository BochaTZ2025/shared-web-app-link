import { agentDateRange } from "@/lib/agents";

export type CommissionEarning = { amount: number | string; status: string; created_at: string };

export function agentPeriodEarnings(rows: CommissionEarning[], now = new Date()) {
  const total = (period: string) => {
    const from = agentDateRange(period, "", "", now).from;
    if (!from) return 0;
    return rows.reduce((sum, row) => {
      const timestamp = new Date(row.created_at).getTime();
      if (
        !["pending", "approved", "paid"].includes(row.status) ||
        timestamp < new Date(from).getTime() ||
        timestamp > now.getTime()
      )
        return sum;
      return sum + Number(row.amount);
    }, 0);
  };
  return { today: total("today"), week: total("week"), month: total("month") };
}
