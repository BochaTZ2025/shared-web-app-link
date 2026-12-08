import { seo } from "@/lib/seo";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { reconcileSonicDeposits } from "@/lib/sonicpesa.functions";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PageTitle } from "@/components/site/RequireAuth";
import { StatusBadge } from "@/components/site/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { dateTime, money } from "@/lib/format";
import { Withdrawals } from "@/components/site/AdminWithdrawals";
import { WithdrawalAuditHistory } from "@/components/site/WithdrawalAuditHistory";
import { currencyForCountry } from "@/lib/countries";

export const Route = createFileRoute("/admin/payments")({
  head: () => ({
    meta: [
      ...seo("Admin payments", "Review WinPari deposits and withdrawals.").meta,
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Payments,
});
const sel = "h-9 rounded-md border bg-background px-2 text-sm";
const TYPES = [
  "deposit",
  "withdrawal",
  "bet_stake",
  "bet_win",
  "bet_refund",
  "adjustment",
  "bonus",
] as const;
const STATUSES = ["pending", "successful", "failed", "reversed"] as const;

function Payments() {
  const reconcile = useServerFn(reconcileSonicDeposits);
  const [type, setType] = useState("all");
  const [status, setStatus] = useState("all");
  const [ref, setRef] = useState("");
  const tx = useQuery({
    queryKey: ["admin-tx", type, status, ref],
    refetchInterval: 30000,
    queryFn: async () => {
      await reconcile({ data: { admin: true } });
      let r = supabase
        .from("transactions")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200);
      if (type !== "all") r = r.eq("type", type as (typeof TYPES)[number]);
      if (status !== "all") r = r.eq("status", status as (typeof STATUSES)[number]);
      if (ref.trim()) r = r.ilike("reference", `%${ref.trim()}%`);
      const { data, error } = await r;
      if (error) throw error;
      return data;
    },
  });
  const profiles = useQuery({
    queryKey: ["admin-payment-profiles"],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("id,phone,full_name,country");
      if (error) throw error;
      return new Map(data.map((profile) => [profile.id, profile]));
    },
  });
  return (
    <div className="space-y-5">
      <PageTitle
        title="Wallet & Payments"
        sub="Review deposits, withdrawals, and payment processing activity."
      />
      <Withdrawals />
      <WithdrawalAuditHistory />
      <div className="rounded-xl border bg-card p-3">
        <h2 className="mb-2 text-xl font-bold uppercase">Transactions ledger</h2>
        <div className="mb-2 flex flex-wrap gap-2">
          <select className={sel} value={type} onChange={(e) => setType(e.target.value)}>
            <option value="all">All types</option>
            {TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <select className={sel} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">All statuses</option>
            {STATUSES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <Input
            className="max-w-xs"
            placeholder="Reference"
            value={ref}
            onChange={(e) => setRef(e.target.value)}
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="p-2">Mteja</th>
                <th className="p-2">Time</th>
                <th className="p-2">Type</th>
                <th className="p-2">Amount</th>
                <th className="p-2">Status</th>
                <th className="p-2">Provider</th>
                <th className="p-2">Reference</th>
                <th className="p-2">Balance after</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {tx.data?.map((t) => (
                <tr key={t.id}>
                  <td className="p-2 whitespace-nowrap">
                    {profiles.data?.get(t.user_id)?.phone ?? t.phone ?? "—"}
                    {profiles.data?.get(t.user_id)?.full_name && (
                      <p className="text-xs text-muted-foreground">
                        {profiles.data.get(t.user_id)?.full_name}
                      </p>
                    )}
                  </td>
                  <td className="p-2 text-xs">{dateTime(t.created_at)}</td>
                  <td className="p-2">{t.type}</td>
                  <td
                    className={`p-2 font-semibold ${Number(t.amount) < 0 ? "text-destructive" : "text-primary"}`}
                  >
                    {money(t.amount, currencyForCountry(profiles.data?.get(t.user_id)?.country))}
                  </td>
                  <td className="p-2">
                    <StatusBadge status={t.status} />
                  </td>
                  <td className="p-2">{t.provider}</td>
                  <td className="max-w-[160px] truncate p-2 font-mono text-xs" title={t.reference}>
                    {t.reference}
                  </td>
                  <td className="p-2">
                    {money(
                      t.balance_after,
                      currencyForCountry(profiles.data?.get(t.user_id)?.country),
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
