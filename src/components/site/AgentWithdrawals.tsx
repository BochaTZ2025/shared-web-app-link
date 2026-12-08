import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { dateTime, errMsg, money } from "@/lib/format";
import { paymentState } from "@/lib/payment-receipt";
import { Button } from "@/components/ui/button";

export function AgentWithdrawals({ userId }: { userId: string }) {
  const q = useQuery({
    queryKey: ["agent-withdrawals", userId],
    enabled: !!userId,
    refetchInterval: 5000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("withdrawals")
        .select("id,transaction_id,amount,status,created_at,note")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(10);
      if (error) throw error;
      return data;
    },
  });

  return (
    <section className="space-y-3 rounded-lg border bg-card p-4">
      <h2 className="text-xl font-bold">Kutoa hela</h2>
      <p className="text-xs text-muted-foreground">
        Unapoomba kutoa pesa, hali huwa “Withdraw successful” papo hapo bila kusubiri admin.
      </p>
      {q.error && (
        <p role="alert" className="text-sm text-destructive">
          {errMsg(q.error)}
        </p>
      )}
      {q.isLoading && <p className="text-sm text-muted-foreground">Inapakia kutoa hela…</p>}
      <div className="divide-y">
        {q.data?.map((w) => {
          const state = paymentState(w.status, w.status, w.note);
          const label = w.status === "successful" ? "Withdraw successful" : state.label;
          return (
            <div key={w.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-bold">{money(w.amount)}</p>
                <p className="text-xs text-muted-foreground">{dateTime(w.created_at)}</p>
                <p
                  role="status"
                  className={`mt-1 font-semibold ${w.status === "successful" ? "text-primary" : "text-muted-foreground"}`}
                >
                  {label}
                </p>
              </div>
              <Button asChild size="sm" variant="outline">
                <Link to="/payment/$transactionId" params={{ transactionId: w.transaction_id }}>
                  {w.status === "successful" ? "Risiti" : "Taarifa"}
                </Link>
              </Button>
            </div>
          );
        })}
        {q.data?.length === 0 && (
          <p className="py-3 text-sm text-muted-foreground">Bado hujatoa hela.</p>
        )}
      </div>
    </section>
  );
}
