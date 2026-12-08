import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Copy, Users } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { fetchAgentDashboard } from "@/lib/agents";
import { seo } from "@/lib/seo";
import { money, errMsg } from "@/lib/format";
import { RequireAuth } from "@/components/site/RequireAuth";
import { AgentReport, AgentStats } from "@/components/site/AgentReport";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { agentReferralUrl } from "@/lib/share";
import { AgentWithdrawals } from "@/components/site/AgentWithdrawals";

export const Route = createFileRoute("/agent")({
  ssr: false,
  head: () =>
    seo("Agent Dashboard", "Taarifa binafsi za referrals na kamisheni za wakala wa WinPari."),
  component: () => (
    <RequireAuth>
      <AgentDashboard />
    </RequireAuth>
  ),
});
function AgentDashboard() {
  const { user } = useAuth();
  const q = useQuery({
    queryKey: ["agent-dashboard", user?.id],
    queryFn: fetchAgentDashboard,
    enabled: !!user,
    refetchInterval: 30000,
  });
  if (q.isLoading) return <Skeleton className="h-64" />;
  if (q.error)
    return (
      <p role="alert" className="text-destructive">
        {errMsg(q.error)}
      </p>
    );
  if (!q.data) return <p>Agent Dashboard inapatikana kwa mawakala walioidhinishwa pekee.</p>;
  const d = q.data;
  const link = agentReferralUrl(d.agent.promo_code);
  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success("Imenakiliwa");
    } catch {
      toast.error("Imeshindikana kunakili");
    }
  };
  return (
    <div className="space-y-6">
      <header className="border-b pb-4">
        <h1 className="flex items-center gap-2 text-3xl font-bold">
          <Users className="text-primary" /> Agent Dashboard
        </h1>
        <p className="mt-2 break-all text-xs text-muted-foreground">
          Agent ID: {d.agent.user_id} · {user?.user_metadata?.["phone"]}
        </p>
      </header>
      <section className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Promo Code · Commission {d.agent.commission_pct}%
        </p>
        <div className="flex items-center gap-4">
          <strong className="text-3xl text-primary">{d.agent.promo_code}</strong>
          <Button
            variant="outline"
            size="icon"
            aria-label="Copy Promo Code"
            onClick={() => copy(d.agent.promo_code)}
          >
            <Copy className="size-4" />
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <p className="min-w-0 flex-1 break-all text-sm">{link}</p>
          <Button
            variant="outline"
            size="icon"
            aria-label="Copy Referral Link"
            onClick={() => copy(link)}
          >
            <Copy className="size-4" />
          </Button>
        </div>
      </section>
      <AgentStats
        items={[
          { label: "Hawajadeposit", value: d.registrations - d.depositing_users },
          { label: "Kamisheni inayosubiri", value: money(d.commission_pending) },
          { label: "Kamisheni iliyoidhinishwa", value: money(d.commission_approved) },
          { label: "Kamisheni iliyolipwa", value: money(d.commission_paid) },
        ]}
      />
      <AgentWithdrawals userId={d.agent.user_id} />
      <AgentReport agentId={d.agent.user_id} />
    </div>
  );
}
