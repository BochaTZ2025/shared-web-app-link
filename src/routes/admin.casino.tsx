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

export const Route = createFileRoute("/admin/casino")({
  head: () => ({
    meta: [
      ...seo("Admin casino", "Manage WinPari games.").meta,
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminCasino,
});

const CATS = ["Popular", "Hot", "New", "Exclusive"];
const empty = { title: "", category: "Popular", image_url: "", game_url: "" };

function AdminCasino() {
  const qc = useQueryClient();
  const [f, setF] = useState(empty);
  const games = useQuery({
    queryKey: ["admin-casino"],
    queryFn: async () => {
      const { data, error } = await supabase.from("casino_games").select("*").order("sort");
      if (error) throw error;
      return data;
    },
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["admin-casino"] });
    qc.invalidateQueries({ queryKey: ["casino-games"] });
  };
  const run = async (p: PromiseLike<{ error: unknown }>, msg: string) => {
    const { error } = await p;
    if (error) toast.error(errMsg(error));
    else {
      toast.success(msg);
      refresh();
    }
  };
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (f.title.trim().length < 2) {
      toast.error("Weka jina la game");
      return;
    }
    run(
      supabase.from("casino_games").insert({
        title: f.title.trim(),
        category: f.category,
        image_url: f.image_url.trim() || null,
        game_url: f.game_url.trim() || null,
        sort: (games.data?.length ?? 0) + 1,
      }),
      "Game imeongezwa",
    );
    setF(empty);
  };

  return (
    <div className="space-y-4">
      <PageTitle
        title="Casino Games"
        sub="Pachika games zote za casino hapa: jina, picha na link ya game."
      />
      <form onSubmit={add} className="grid gap-2 rounded-xl border bg-card p-3 sm:grid-cols-2">
        <Input
          placeholder="Jina la game (mf. Aviator)"
          value={f.title}
          onChange={(e) => setF({ ...f, title: e.target.value })}
        />
        <select
          className="h-9 rounded-md border bg-background px-2 text-sm"
          value={f.category}
          onChange={(e) => setF({ ...f, category: e.target.value })}
        >
          {CATS.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <Input
          placeholder="Link ya picha (https://...)"
          value={f.image_url}
          onChange={(e) => setF({ ...f, image_url: e.target.value })}
        />
        <Input
          placeholder="Link ya game (https://...)"
          value={f.game_url}
          onChange={(e) => setF({ ...f, game_url: e.target.value })}
        />
        <Button type="submit" className="sm:col-span-2">
          Ongeza game
        </Button>
      </form>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {games.data?.map((g) => (
          <div key={g.id} className="overflow-hidden rounded-xl border bg-card">
            {g.image_url ? (
              <img
                src={g.image_url}
                alt={g.title}
                loading="lazy"
                className="aspect-square w-full object-cover"
              />
            ) : (
              <div className="flex aspect-square items-center justify-center bg-muted text-sm text-muted-foreground">
                Hakuna picha
              </div>
            )}
            <div className="space-y-2 p-2">
              <p className="truncate text-sm font-bold">{g.title}</p>
              <p className="text-xs text-muted-foreground">{g.category}</p>
              <div className="flex items-center justify-between">
                <Switch
                  checked={g.active}
                  onCheckedChange={(v) =>
                    run(
                      supabase.from("casino_games").update({ active: v }).eq("id", g.id),
                      "Imesasishwa",
                    )
                  }
                />
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Futa"
                  onClick={() =>
                    run(supabase.from("casino_games").delete().eq("id", g.id), "Imefutwa")
                  }
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
