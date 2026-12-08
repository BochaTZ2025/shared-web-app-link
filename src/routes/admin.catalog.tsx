import { seo } from "@/lib/seo";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageTitle } from "@/components/site/RequireAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { errMsg } from "@/lib/format";

export const Route = createFileRoute("/admin/catalog")({
  head: () => ({
    meta: [
      ...seo("Sports catalog", "Manage WinPari sports, leagues and teams.").meta,
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Catalog,
});
const sel = "h-9 rounded-md border bg-background px-2 text-sm";

function Catalog() {
  const qc = useQueryClient();
  const [sportId, setSportId] = useState("");
  const sports = useQuery({
    queryKey: ["cat-sports"],
    queryFn: async () => (await supabase.from("sports").select("*").order("sort")).data ?? [],
  });
  const leagues = useQuery({
    queryKey: ["cat-leagues"],
    queryFn: async () => (await supabase.from("leagues").select("*").order("name")).data ?? [],
  });
  const teams = useQuery({
    queryKey: ["cat-teams"],
    queryFn: async () => (await supabase.from("teams").select("*").order("name")).data ?? [],
  });
  const sid = sportId || sports.data?.[0]?.id || "";
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["cat-sports"] });
    qc.invalidateQueries({ queryKey: ["cat-leagues"] });
    qc.invalidateQueries({ queryKey: ["cat-teams"] });
    qc.invalidateQueries({ queryKey: ["matches"] });
    qc.invalidateQueries({ queryKey: ["admin-leagues"] });
  };
  const run = async (p: PromiseLike<{ error: unknown }>, msg: string) => {
    const { error } = await p;
    if (error)
      toast.error(
        errMsg(error).includes("foreign key")
          ? "In use by matches — deactivate instead."
          : errMsg(error),
      );
    else {
      toast.success(msg);
      refresh();
    }
  };

  return (
    <div className="space-y-4">
      <PageTitle title="Sports, Leagues & Teams" />
      <Card title="Sports">
        <AddRow
          placeholder="Sport name (e.g. Volleyball)"
          onAdd={(name) =>
            run(
              supabase.from("sports").insert({
                name,
                slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
                sort: (sports.data?.length ?? 0) + 1,
              }),
              "Sport added",
            )
          }
        />
        {sports.data?.map((s) => (
          <Row
            key={s.id}
            label={`${s.icon ?? ""} ${s.name}`}
            active={s.active}
            onToggle={(v) =>
              run(supabase.from("sports").update({ active: v }).eq("id", s.id), "Updated")
            }
            onDelete={() => run(supabase.from("sports").delete().eq("id", s.id), "Deleted")}
          />
        ))}
      </Card>
      <div className="flex items-center gap-2">
        <span className="text-sm font-semibold">Sport:</span>
        <select className={sel} value={sid} onChange={(e) => setSportId(e.target.value)}>
          {sports.data?.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Leagues">
          <AddRow
            placeholder="League name"
            onAdd={(name) =>
              run(supabase.from("leagues").insert({ name, sport_id: sid }), "League added")
            }
          />
          {leagues.data
            ?.filter((l) => l.sport_id === sid)
            .map((l) => (
              <Row
                key={l.id}
                label={`${l.name} ${l.country ? `· ${l.country}` : ""}`}
                active={l.active}
                onToggle={(v) =>
                  run(supabase.from("leagues").update({ active: v }).eq("id", l.id), "Updated")
                }
                onDelete={() => run(supabase.from("leagues").delete().eq("id", l.id), "Deleted")}
              />
            ))}
        </Card>
        <Card title="Teams">
          <AddRow
            placeholder="Team name"
            onAdd={(name) =>
              run(supabase.from("teams").insert({ name, sport_id: sid }), "Team added")
            }
          />
          {teams.data
            ?.filter((t) => t.sport_id === sid)
            .map((t) => (
              <Row
                key={t.id}
                label={t.name}
                onDelete={() => run(supabase.from("teams").delete().eq("id", t.id), "Deleted")}
              />
            ))}
        </Card>
      </div>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border bg-card p-3">
      <h2 className="mb-2 text-xl font-bold uppercase">{title}</h2>
      <div className="divide-y">{children}</div>
    </div>
  );
}
function AddRow({ placeholder, onAdd }: { placeholder: string; onAdd: (v: string) => void }) {
  const [v, setV] = useState("");
  return (
    <form
      className="flex gap-2 pb-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (v.trim().length >= 2) {
          onAdd(v.trim().slice(0, 80));
          setV("");
        }
      }}
    >
      <Input value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} />
      <Button type="submit">Add</Button>
    </form>
  );
}
function Row({
  label,
  active,
  onToggle,
  onDelete,
}: {
  label: string;
  active?: boolean;
  onToggle?: (v: boolean) => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex items-center gap-2 py-1.5 text-sm">
      <span className="flex-1">{label}</span>
      {onToggle && <Switch checked={!!active} onCheckedChange={onToggle} />}
      <Button
        size="icon"
        variant="ghost"
        onClick={() => confirm(`Delete ${label}?`) && onDelete()}
        aria-label="Delete"
      >
        <Trash2 />
      </Button>
    </div>
  );
}
