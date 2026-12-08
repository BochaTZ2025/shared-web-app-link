import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { MatchRow } from "@/lib/matches";
import { errMsg } from "@/lib/format";

type Log = {
  id: number;
  action: string;
  entity: string;
  entity_id: string | null;
  details: { old?: Record<string, unknown>; new?: Record<string, unknown> } | null;
  created_at: string;
};

function describe(l: Log, labels: Record<string, string>) {
  const o = l.details?.old ?? {},
    n = l.details?.new ?? {};
  const name = labels[l.entity_id ?? ""] ?? l.entity;
  if (l.action === "insert") return `${name}: imeongezwa`;
  if (l.action === "delete") return `${name}: imefutwa`;
  const parts: string[] = [];
  for (const k of [
    "price",
    "status",
    "published",
    "featured",
    "home_score",
    "away_score",
    "kickoff_at",
    "result",
  ]) {
    if (k in n && JSON.stringify(o[k]) !== JSON.stringify(n[k]))
      parts.push(`${k} ${String(o[k] ?? "—")} → ${String(n[k] ?? "—")}`);
  }
  return parts.length ? `${name}: ${parts.join(", ")}` : null;
}

export function MatchChangeLog({ m }: { m: MatchRow }) {
  const labels: Record<string, string> = { [m.id]: "Mechi" };
  for (const k of m.markets) {
    labels[k.id] = `Soko ${k.name}`;
    for (const o of k.odds) labels[o.id] = `${k.name} · ${o.label}`;
  }
  const ids = Object.keys(labels);
  const q = useQuery({
    queryKey: ["match-log", m.id, ids.length],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("audit_logs")
        .select("id,action,entity,entity_id,details,created_at")
        .in("entity", ["matches", "markets", "odds"])
        .in("entity_id", ids)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data as unknown as Log[];
    },
  });
  const rows = (q.data ?? []).map((l) => ({ l, text: describe(l, labels) })).filter((r) => r.text);
  return (
    <div className="space-y-2">
      <h3 className="font-display text-lg font-bold uppercase">Historia ya mabadiliko</h3>
      {q.error && <p className="text-sm text-destructive">{errMsg(q.error)}</p>}
      <div className="max-h-64 divide-y overflow-y-auto rounded-lg border">
        {rows.map(({ l, text }) => (
          <div key={l.id} className="flex flex-wrap justify-between gap-2 p-2 text-xs">
            <span className="min-w-0 break-words">{text}</span>
            <span className="text-muted-foreground">
              {new Date(l.created_at).toLocaleString("sw-TZ", { timeZone: "Africa/Dar_es_Salaam" })}
            </span>
          </div>
        ))}
        {!q.isLoading && rows.length === 0 && (
          <p className="p-3 text-xs text-muted-foreground">Hakuna mabadiliko bado.</p>
        )}
      </div>
    </div>
  );
}
