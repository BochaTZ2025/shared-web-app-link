import { seo } from "@/lib/seo";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PageTitle } from "@/components/site/RequireAuth";
import { dateTime, errMsg } from "@/lib/format";

export const Route = createFileRoute("/admin/settlements")({
  head: () => ({
    meta: [
      ...seo("Admin settlements", "Review WinPari results and settlement history.").meta,
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Settlements,
});

function Settlements() {
  const q = useQuery({
    queryKey: ["admin-settlements"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("settlements")
        .select(
          "*, market:markets(name, odds(id,label), match:matches(home:teams!matches_home_team_id_fkey(name), away:teams!matches_away_team_id_fkey(name)))",
        )
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data;
    },
  });
  return (
    <div>
      <PageTitle title="Settlements" sub="Every settlement and correction, newest first." />
      {q.error && <p className="text-destructive">{errMsg(q.error)}</p>}
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
            <tr>
              <th className="p-2">Time</th>
              <th className="p-2">Match</th>
              <th className="p-2">Market</th>
              <th className="p-2">Result</th>
              <th className="p-2">Bets</th>
              <th className="p-2">Note</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {q.data?.map((s) => (
              <tr key={s.id}>
                <td className="p-2 text-xs">{dateTime(s.created_at)}</td>
                <td className="p-2">
                  {s.market?.match?.home?.name} vs {s.market?.match?.away?.name}
                </td>
                <td className="p-2">{s.market?.name}</td>
                <td className="p-2 font-semibold">
                  {s.is_void
                    ? "VOID"
                    : s.market?.odds
                        .filter((o) => s.winning_odd_ids.includes(o.id))
                        .map((o) => o.label)
                        .join(", ")}
                  {s.is_correction && (
                    <span className="ml-1 rounded bg-destructive/15 px-1 text-[10px] text-destructive">
                      CORRECTION
                    </span>
                  )}
                </td>
                <td className="p-2">{s.bets_affected}</td>
                <td className="p-2 text-xs text-muted-foreground">{s.note}</td>
              </tr>
            ))}
            {q.data?.length === 0 && (
              <tr>
                <td colSpan={6} className="p-6 text-center text-muted-foreground">
                  No settlements yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
