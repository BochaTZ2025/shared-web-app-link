import { seo } from "@/lib/seo";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PageTitle } from "@/components/site/RequireAuth";
import { Input } from "@/components/ui/input";
import { dateTime, errMsg } from "@/lib/format";

export const Route = createFileRoute("/admin/audit")({
  head: () => ({
    meta: [
      ...seo("Audit log", "Review WinPari administrative actions.").meta,
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Audit,
});

function Audit() {
  const [f, setF] = useState("");
  const q = useQuery({
    queryKey: ["admin-audit"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("audit_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(300);
      if (error) throw error;
      const ids = [...new Set(data.map((d) => d.actor_id).filter(Boolean))] as string[];
      const { data: p } = await supabase
        .from("profiles")
        .select("id,email")
        .in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
      return data.map((d) => ({
        ...d,
        actor:
          p?.find((x) => x.id === d.actor_id)?.email ??
          (d.actor_id ? d.actor_id.slice(0, 8) : "system"),
      }));
    },
  });
  const rows = (q.data ?? []).filter(
    (r) => !f || `${r.action} ${r.entity} ${r.actor}`.toLowerCase().includes(f.toLowerCase()),
  );
  return (
    <div>
      <PageTitle title="Audit log" sub="Immutable record of administrative actions (latest 300)." />
      <Input
        className="mb-3 max-w-sm bg-card"
        placeholder="Filter by action, entity or admin"
        value={f}
        onChange={(e) => setF(e.target.value)}
      />
      {q.error && <p className="text-destructive">{errMsg(q.error)}</p>}
      <div className="space-y-1">
        {rows.map((r) => (
          <details key={r.id} className="rounded-lg border bg-card p-2 text-sm">
            <summary className="cursor-pointer">
              <b className="uppercase">{r.action}</b> · {r.entity} ·{" "}
              <span className="text-muted-foreground">
                {r.actor} · {dateTime(r.created_at)}
              </span>
            </summary>
            <pre className="mt-2 max-h-60 overflow-auto rounded bg-muted p-2 text-xs">
              {JSON.stringify(r.details, null, 2)}
            </pre>
          </details>
        ))}
      </div>
    </div>
  );
}
