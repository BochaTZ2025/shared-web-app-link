import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { errMsg, money, ticketTime } from "@/lib/format";

const ACTIONS = [
  "withdrawal_approve",
  "withdrawal_complete_agent",
  "withdrawal_investigate",
  "withdrawal_reject",
] as const;
const ACTION_LABELS: Record<string, string> = {
  withdrawal_approve: "Imeidhinishwa",
  withdrawal_complete_agent: "Withdraw successful",
  withdrawal_investigate: "Imewekwa kwenye uchunguzi",
  withdrawal_reject: "Imekataliwa",
};

export function WithdrawalAuditHistory() {
  const q = useQuery({
    queryKey: ["admin-withdrawal-audit"],
    refetchInterval: 10000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("audit_logs")
        .select("id,actor_id,action,entity_id,details,created_at")
        .eq("entity", "withdrawals")
        .in("action", [...ACTIONS])
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      const ids = [...new Set(data.map((row) => row.actor_id).filter((id): id is string => !!id))];
      const { data: profiles, error: profileError } = await supabase
        .from("profiles")
        .select("id,full_name,phone,email")
        .in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
      if (profileError) throw profileError;
      return data.map((row) => ({
        ...row,
        actor: profiles?.find((profile) => profile.id === row.actor_id),
      }));
    },
  });

  return (
    <section className="rounded-xl border bg-card p-3" aria-labelledby="withdrawal-audit-title">
      <h2 id="withdrawal-audit-title" className="text-xl font-bold uppercase">
        Historia ya ukaguzi wa withdrawals
      </h2>
      <p className="mb-3 mt-1 text-xs text-muted-foreground">
        Admin aliyechukua hatua, kiasi, mabadiliko ya hali na muda wa Tanzania. Rekodi hizi
        hazifutiki.
      </p>
      {q.error && (
        <p role="alert" className="text-sm text-destructive">
          {errMsg(q.error)}
        </p>
      )}
      {q.isLoading && <p className="py-3 text-sm text-muted-foreground">Inapakia historia…</p>}
      <div className="divide-y">
        {q.data?.map((row) => {
          const details = (row.details ?? {}) as Record<string, unknown>;
          const amount = details["amount"];
          const hasAmount = typeof amount === "number" || typeof amount === "string";
          const actor =
            [row.actor?.full_name, row.actor?.phone].filter(Boolean).join(" · ") ||
            row.actor?.email ||
            row.actor_id?.slice(0, 8) ||
            "System";
          const from = typeof details["from"] === "string" ? details["from"] : null;
          const to = typeof details["to"] === "string" ? details["to"] : null;
          const note = typeof details["note"] === "string" ? details["note"] : null;
          return (
            <article
              key={row.id}
              className="grid gap-2 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_auto]"
            >
              <div className="min-w-0">
                <p className="font-semibold">
                  {ACTION_LABELS[row.action] ?? row.action}
                  {hasAmount && (
                    <>
                      {" "}
                      · <span className="text-primary">{money(amount)}</span>
                    </>
                  )}
                </p>
                <p className="mt-1 text-xs">
                  <span className="text-muted-foreground">Admin:</span> <b>{actor}</b>
                </p>
                {(from || to) && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Hali: {from ?? "—"} → {to ?? "—"}
                  </p>
                )}
                {note && <p className="mt-1 break-words text-xs text-muted-foreground">{note}</p>}
                <p
                  className="mt-1 truncate font-mono text-[11px] text-muted-foreground"
                  title={row.entity_id ?? undefined}
                >
                  Withdrawal: {row.entity_id ?? "—"}
                </p>
              </div>
              <time
                className="text-xs text-muted-foreground sm:text-right"
                dateTime={row.created_at}
              >
                {ticketTime(row.created_at)}
              </time>
            </article>
          );
        })}
        {q.data?.length === 0 && (
          <p className="py-3 text-sm text-muted-foreground">
            Bado hakuna hatua za withdrawal zilizorekodiwa.
          </p>
        )}
      </div>
    </section>
  );
}
