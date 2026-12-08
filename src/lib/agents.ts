import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";

export const signupSchema = z
  .object({
    phone: z.string().regex(/^\+?\d{9,12}$/, "Weka namba sahihi ya simu"),
    password: z.string().regex(/^\d{4}$/, "Password iwe tarakimu 4"),
    confirm: z.string(),
    promo: z
      .string()
      .trim()
      .toUpperCase()
      .refine((v) => !v || /^[A-Z0-9_-]{3,20}$/.test(v), "Promo code si sahihi"),
    age: z.literal(true, { message: "Lazima uwe na miaka 18 au zaidi" }),
  })
  .refine((v) => v.password === v.confirm, { message: "Password hazifanani", path: ["confirm"] });

export type Agent = {
  user_id: string;
  phone: string | null;
  full_name: string | null;
  promo_code: string;
  commission_pct: number;
  status: string;
  registrations: number;
  depositing_users: number;
  deposit_total: number;
  commission_total: number;
  commission_pending: number;
  commission_approved: number;
  commission_paid: number;
  is_demo: boolean;
};
export type Referral = {
  user_id: string;
  agent_id: string;
  promo_code: string;
  phone: string;
  created_at: string;
  deposit_total: number;
  deposit_count: number;
};
export type Deposit = {
  id: string;
  reference: string;
  agent_id: string;
  user_id: string;
  promo_code: string;
  phone: string;
  amount: number;
  status: string;
  updated_at: string;
  commission_id: string | null;
  commission: number | null;
  commission_pct: number | null;
  commission_status: string | null;
  note: string | null;
};
export type Details = {
  referrals: Referral[];
  deposits: Deposit[];
  payouts: { id: string; amount: number; note: string; created_at: string }[];
};
export type Dashboard = {
  agent: { user_id: string; promo_code: string; commission_pct: number };
  registrations: number;
  depositing_users: number;
  deposit_total: number;
  commission_today: number;
  commission_week: number;
  commission_month: number;
  commission_pending: number;
  commission_approved: number;
  commission_paid: number;
};
export async function fetchAgentDashboard(): Promise<Dashboard | null> {
  const { data, error } = await supabase.rpc("my_agent_dashboard");
  if (error) throw error;
  return data as unknown as Dashboard | null;
}
export function agentDateRange(period: string, start = "", end = "", now = new Date()) {
  const local = new Date(now.getTime() + 3 * 3600000);
  const today = local.toISOString().slice(0, 10);
  let from = "";
  let to = "";
  if (period === "today") from = today;
  if (period === "week") {
    local.setUTCDate(local.getUTCDate() - ((local.getUTCDay() + 6) % 7));
    from = local.toISOString().slice(0, 10);
  }
  if (period === "month") from = today.slice(0, 7) + "-01";
  if (period === "custom") {
    from = start;
    to = end;
  }
  return {
    from: from ? new Date(from + "T00:00:00+03:00").toISOString() : undefined,
    to: to
      ? new Date(new Date(to + "T00:00:00+03:00").getTime() + 86400000).toISOString()
      : undefined,
  };
}
