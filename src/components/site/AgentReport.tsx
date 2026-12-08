import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { agentDateRange, type Details, type Deposit } from "@/lib/agents";
import { money, dateTime, errMsg } from "@/lib/format";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/site/StatusBadge";
import { agentPeriodEarnings } from "@/lib/agent-earnings";

export function AgentStats({ items }: { items: { label: string; value: string | number }[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {items.map((i) => (
        <div key={i.label} className="rounded-lg border bg-card p-4">
          <p className="text-xs text-muted-foreground">{i.label}</p>
          <p className="mt-2 break-words text-xl font-bold">{i.value}</p>
        </div>
      ))}
    </div>
  );
}

export function AgentReport({
  agentId,
  admin = false,
  review,
}: {
  agentId?: string | undefined;
  admin?: boolean;
  review?: (d: Deposit, status: string) => void;
}) {
  const [period, setPeriod] = useState("all");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const range = agentDateRange(period, start, end);
  const monthStart = agentDateRange("month").from;
  const weekStart = agentDateRange("week").from;
  const earningsStart =
    monthStart && weekStart ? (monthStart < weekStart ? monthStart : weekStart) : monthStart;
  const earnings = useQuery({
    queryKey: ["agent-earnings", agentId, earningsStart],
    refetchInterval: 30000,
    queryFn: async () => {
      const rows = [];
      for (let offset = 0; ; offset += 1000) {
        let query = supabase
          .from("agent_commissions")
          .select("id,amount,status,created_at")
          .order("created_at")
          .order("id")
          .range(offset, offset + 999);
        if (agentId) query = query.eq("agent_id", agentId);
        if (earningsStart) query = query.gte("created_at", earningsStart);
        const { data, error } = await query;
        if (error) throw error;
        rows.push(...(data ?? []));
        if (!data || data.length < 1000) break;
      }
      return rows;
    },
  });
  const totals = agentPeriodEarnings(earnings.data ?? []);
  const details = useQuery({
    queryKey: ["agent-details", agentId, range.from, range.to],
    refetchInterval: 15000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("agent_report_details", {
        ...(agentId ? { _agent_id: agentId } : {}),
        ...(range.from ? { _from: range.from } : {}),
        ...(range.to ? { _to: range.to } : {}),
      });
      if (error) throw error;
      return data as unknown as Details;
    },
  });
  const deposits = (details.data?.deposits ?? []).filter(
    (d) =>
      (!status || d.status === status) &&
      (!search ||
        `${d.phone} ${d.promo_code} ${d.reference}`.toLowerCase().includes(search.toLowerCase())),
  );
  const confirmed = deposits.filter((d) => d.status === "successful");
  const commissions = deposits.filter((d) => d.commission_id);
  const sum = (key?: string) =>
    commissions
      .filter((d) => !key || d.commission_status === key)
      .reduce((s, d) => s + Number(d.commission ?? 0), 0);
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-bold">
        Mapato ya wakala{admin && !agentId ? " · Wakala wote" : ""}
      </h2>
      {earnings.isLoading ? (
        <Skeleton className="h-28" />
      ) : earnings.error ? (
        <p role="alert" className="text-destructive">
          {errMsg(earnings.error)}
        </p>
      ) : (
        <AgentStats
          items={[
            { label: "Mapato ya leo", value: money(totals.today) },
            { label: "Mapato ya wiki hii", value: money(totals.week) },
            { label: "Mapato ya mwezi huu", value: money(totals.month) },
          ]}
        />
      )}
      <h2 className="text-xl font-bold">Ripoti ya referrals na deposits</h2>
      <div className="flex flex-wrap gap-2">
        <select
          aria-label="Muda wa ripoti"
          className="h-10 rounded-md border bg-card px-3"
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
        >
          <option value="all">Muda wote</option>
          <option value="today">Leo</option>
          <option value="week">Wiki hii</option>
          <option value="month">Mwezi huu</option>
          <option value="custom">Tarehe maalumu</option>
        </select>
        {period === "custom" && (
          <>
            <Input
              aria-label="Kuanzia tarehe"
              className="w-40"
              type="date"
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
            <Input
              aria-label="Hadi tarehe"
              className="w-40"
              type="date"
              min={start}
              value={end}
              onChange={(e) => setEnd(e.target.value)}
            />
          </>
        )}
        <select
          aria-label="Deposit status"
          className="h-10 rounded-md border bg-card px-3"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">Deposits zote</option>
          {["successful", "pending", "failed", "reversed"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <Input
          aria-label="Tafuta referral"
          className="max-w-xs"
          placeholder="Simu, promo code au reference"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      {details.isLoading ? (
        <Skeleton className="h-40" />
      ) : details.error ? (
        <p role="alert" className="text-destructive">
          {errMsg(details.error)}
        </p>
      ) : (
        <>
          <AgentStats
            items={[
              { label: "Waliosajiliwa", value: details.data?.referrals.length ?? 0 },
              { label: "Waliodeposit", value: new Set(confirmed.map((d) => d.user_id)).size },
              { label: "Deposits zilizothibitishwa", value: confirmed.length },
              {
                label: "Jumla ya deposits",
                value: money(confirmed.reduce((s, d) => s + Number(d.amount), 0)),
              },
              { label: "Kamisheni zote", value: money(sum()) },
              { label: "Pending", value: money(sum("pending")) },
              { label: "Approved", value: money(sum("approved")) },
              { label: "Paid", value: money(sum("paid")) },
            ]}
          />
          <h3 className="font-bold">Waliosajiliwa</h3>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted">
                <tr>
                  <th className="p-3">Simu</th>
                  <th className="p-3">Promo code</th>
                  <th className="p-3">Usajili</th>
                  <th className="p-3">Deposits</th>
                  <th className="p-3">Jumla</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {details.data?.referrals
                  .filter(
                    (r) =>
                      !search ||
                      `${r.phone} ${r.promo_code}`.toLowerCase().includes(search.toLowerCase()),
                  )
                  .map((r) => (
                    <tr key={r.user_id}>
                      <td className="p-3 whitespace-nowrap">{r.phone}</td>
                      <td className="p-3">{r.promo_code}</td>
                      <td className="p-3 whitespace-nowrap">{dateTime(r.created_at)}</td>
                      <td className="p-3">{r.deposit_count ? r.deposit_count : "Hajadeposit"}</td>
                      <td className="p-3 whitespace-nowrap">{money(r.deposit_total)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
            {!details.data?.referrals.length && (
              <p className="p-4 text-muted-foreground">Hakuna usajili kwenye kipindi hiki.</p>
            )}
          </div>
          <h3 className="font-bold">Deposits na kamisheni</h3>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted">
                <tr>
                  {[
                    "Simu / Reference",
                    "Tarehe",
                    "Deposit",
                    "Status",
                    "Rate",
                    "Kamisheni",
                    "Commission status",
                    ...(admin ? ["Hatua"] : []),
                  ].map((h) => (
                    <th key={h} className="p-3 whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {deposits.map((d) => (
                  <tr key={d.id}>
                    <td className="p-3">
                      <p>{d.phone}</p>
                      <p className="max-w-44 break-all text-xs text-muted-foreground">
                        {d.reference}
                      </p>
                      <p className="text-xs">{d.promo_code}</p>
                    </td>
                    <td className="p-3 whitespace-nowrap">{dateTime(d.updated_at)}</td>
                    <td className="p-3 whitespace-nowrap">{money(d.amount)}</td>
                    <td className="p-3">
                      <StatusBadge status={d.status} />
                    </td>
                    <td className="p-3">
                      {d.commission_pct == null ? "—" : `${d.commission_pct}%`}
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      {d.commission_id ? money(d.commission) : "—"}
                    </td>
                    <td className="p-3">
                      {d.commission_status ?? "—"}
                      {d.note && <p className="max-w-48 text-xs text-muted-foreground">{d.note}</p>}
                    </td>
                    {admin && (
                      <td className="p-3">
                        <div className="flex gap-1">
                          {d.commission_status === "pending" && (
                            <Button size="sm" onClick={() => review?.(d, "approved")}>
                              Approve
                            </Button>
                          )}
                          {d.commission_status === "approved" && (
                            <Button size="sm" onClick={() => review?.(d, "paid")}>
                              Mark paid
                            </Button>
                          )}
                          {["pending", "approved"].includes(d.commission_status ?? "") && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => review?.(d, "rejected")}
                            >
                              Reject
                            </Button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            {!deposits.length && (
              <p className="p-4 text-muted-foreground">Hakuna deposits kwenye kipindi hiki.</p>
            )}
          </div>
          <h3 className="font-bold">Malipo ya kamisheni</h3>
          <div className="divide-y">
            {details.data?.payouts.map((p) => (
              <div key={p.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                <span>
                  {dateTime(p.created_at)} · {p.note}
                </span>
                <b>{money(p.amount)}</b>
              </div>
            ))}
            {!details.data?.payouts.length && (
              <p className="text-sm text-muted-foreground">Hakuna malipo yaliyothibitishwa.</p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
