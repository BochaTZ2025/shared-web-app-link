import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { sendWithdrawalPayout } from "@/lib/withdrawals.functions";
import { reviewWithdrawalWithSms } from "@/lib/sms.functions";
import { StatusBadge } from "@/components/site/StatusBadge";
import { Button } from "@/components/ui/button";
import { dateTime, errMsg, money } from "@/lib/format";
import { Link } from "@tanstack/react-router";
import { withdrawalActions } from "@/lib/withdrawal-actions";
import { currencyForCountry } from "@/lib/countries";

const TABS = [
  "pending",
  "investigating",
  "approved",
  "processing",
  "successful",
  "rejected",
  "failed",
] as const;

export function Withdrawals() {
  const qc = useQueryClient();
  const pay = useServerFn(sendWithdrawalPayout);
  const review = useServerFn(reviewWithdrawalWithSms);
  const [tab, setTab] = useState<(typeof TABS)[number]>("pending");
  const [busy, setBusy] = useState<string | null>(null);
  const counts = useQuery({
    queryKey: ["admin-wd-counts"],
    queryFn: async () => {
      const { data, error } = await supabase.from("withdrawals").select("status");
      if (error) throw error;
      const c: Record<string, number> = {};
      data?.forEach((w) => {
        c[w.status] = (c[w.status] ?? 0) + 1;
      });
      return c;
    },
    refetchInterval: 15000,
  });
  const wds = useQuery({
    queryKey: ["admin-wd", tab],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("withdrawals")
        .select("*")
        .eq("status", tab)
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      const ids = data.map((w) => w.user_id);
      const { data: p, error: profileError } = await supabase
        .from("profiles")
        .select("id,full_name,email,phone,status,country")
        .in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
      if (profileError) throw profileError;
      const { data: ag, error: agentError } = await supabase
        .from("agents")
        .select("user_id")
        .in("user_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
      if (agentError) throw agentError;
      return data.map((w) => ({
        ...w,
        profile: p?.find((x) => x.id === w.user_id),
        isAgent: !!ag?.some((a) => a.user_id === w.user_id),
      }));
    },
    refetchInterval: 15000,
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["admin-wd"] });
    qc.invalidateQueries({ queryKey: ["admin-wd-counts"] });
    qc.invalidateQueries({ queryKey: ["admin-tx"] });
    qc.invalidateQueries({ queryKey: ["admin-withdrawal-audit"] });
  };

  const act = async (id: string, action: "approve" | "reject" | "investigate", isAgent = false) => {
    if (busy) return;
    const note =
      action === "reject"
        ? prompt("Sababu ya kukataa (lazima) / Rejection reason")
        : action === "investigate"
          ? prompt("Kumbukumbu ya uchunguzi / Investigation note")
          : null;
    if (action === "reject" && (!note || note.trim().length < 3))
      return void toast.error("Reason required");
    if (
      action === "approve" &&
      !confirm(
        isAgent
          ? "Idhinisha withdrawal ya agent? Hali itakuwa ‘Withdraw successful’ mara moja."
          : "Idhinisha na utoe taarifa kwanza? Malipo yatatumwa tofauti.",
      )
    )
      return;
    setBusy(id);
    try {
      const result = await review({ data: { id, action, note } });
      if (action === "approve") {
        const completedAgent = (result as { status?: string } | null)?.status === "successful";
        setTab(completedAgent ? "successful" : "approved");
        toast.success(
          completedAgent
            ? "Withdraw successful — agent ameidhinishwa."
            : "Imeidhinishwa; taarifa ipo. Tuma malipo ukishakagua.",
        );
      } else
        toast.success(
          action === "reject" ? "Rejected — funds returned" : "Marked for investigation",
        );
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(null);
      refresh();
    }
  };
  const retry = async (id: string) => {
    if (busy || !confirm("Tuma pesa kwa namba iliyopo kwenye ombi hili?")) return;
    setBusy(id);
    try {
      await pay({ data: { id } });
      toast.success("Imetumwa tena");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(null);
      refresh();
    }
  };

  return (
    <div className="rounded-xl border bg-card p-3">
      <h2 className="mb-2 text-xl font-bold uppercase">Withdrawals</h2>
      <div className="mb-3 flex flex-wrap gap-1">
        {TABS.map((t) => (
          <Button
            key={t}
            size="sm"
            variant={tab === t ? "default" : "outline"}
            onClick={() => setTab(t)}
            className="capitalize"
          >
            {t} ({counts.data?.[t] ?? 0})
          </Button>
        ))}
      </div>
      <p className="mb-2 text-xs text-muted-foreground">
        Agent: withdrawal mpya huwa “Withdraw successful” papo hapo bila idhini. Mteja wa kawaida:
        idhinisha kisha tuma malipo.
      </p>
      {(wds.error || counts.error) && (
        <p role="alert" className="text-destructive">
          {errMsg(wds.error || counts.error)}
        </p>
      )}
      {wds.isLoading && <p className="py-3 text-muted-foreground">Inapakia maombi…</p>}
      <div className="divide-y text-sm">
        {wds.data?.map((w) => (
          <div key={w.id} className="flex flex-wrap items-center gap-2 py-2">
            <div className="min-w-0 flex-1">
              <p>
                <b>{money(w.amount, currencyForCountry(w.profile?.country))}</b> → {w.provider}{" "}
                {w.phone} <StatusBadge status={w.status} />
                {w.isAgent && <b className="ml-1 text-xs text-primary">AGENT</b>}
              </p>
              <p className="text-xs text-muted-foreground">
                {w.profile?.full_name ?? w.profile?.email}{" "}
                {w.profile?.status !== "active" && (
                  <b className="text-destructive">[{w.profile?.status}]</b>
                )}{" "}
                · {dateTime(w.created_at)}
              </p>
              <p className="truncate font-mono text-xs text-muted-foreground">
                {w.payout_reference ?? w.id}
                {w.provider_ref ? ` · gw ${w.provider_ref}` : ""}
              </p>
              {(w.note || w.last_error) && (
                <p className="text-xs">
                  {w.note}
                  {w.last_error && <span className="text-destructive"> · {w.last_error}</span>}
                </p>
              )}
            </div>
            {withdrawalActions(w.status).approve && (
              <Button
                size="sm"
                disabled={busy !== null}
                onClick={() => act(w.id, "approve", w.isAgent)}
              >
                {w.isAgent ? "Idhinisha (Agent)" : "Idhinisha kwanza"}
              </Button>
            )}
            {withdrawalActions(w.status).send && (
              <Button size="sm" disabled={busy !== null} onClick={() => retry(w.id)}>
                Tuma malipo
              </Button>
            )}
            <Button asChild size="sm" variant="outline">
              <Link to="/payment/$transactionId" params={{ transactionId: w.transaction_id }}>
                {w.status === "successful" ? "Risiti" : "Taarifa"}
              </Link>
            </Button>
            {withdrawalActions(w.status).investigate && (
              <Button
                size="sm"
                variant="outline"
                disabled={busy !== null}
                onClick={() => act(w.id, "investigate")}
              >
                Investigate
              </Button>
            )}
            {withdrawalActions(w.status).reject && (
              <Button
                size="sm"
                variant="destructive"
                disabled={busy !== null}
                onClick={() => act(w.id, "reject")}
              >
                Reject
              </Button>
            )}
          </div>
        ))}
        {wds.data?.length === 0 && <p className="py-3 text-muted-foreground">Hakuna.</p>}
      </div>
    </div>
  );
}
