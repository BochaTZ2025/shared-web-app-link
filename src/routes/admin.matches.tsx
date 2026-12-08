import { seo } from "@/lib/seo";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { ADMIN_MATCH_SELECT as MATCH_SELECT, type MatchRow, type Market } from "@/lib/matches";
import { PageTitle } from "@/components/site/RequireAuth";
import { StatusBadge } from "@/components/site/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { NewFixturesDialog } from "@/components/site/NewFixturesDialog";
import { MatchChangeLog } from "@/components/site/MatchChangeLog";
import { errMsg, kickoff } from "@/lib/format";
import { useServerFn } from "@tanstack/react-start";
import { adminFootballSync } from "@/lib/withdrawals.functions";
import { LiveMatchControls } from "@/components/site/LiveMatchControls";

export const Route = createFileRoute("/admin/matches")({
  head: () => ({
    meta: [
      ...seo("Admin matches", "Manage WinPari fixtures, odds and scores.").meta,
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminMatches,
});

const STATUSES = ["upcoming", "live", "suspended", "finished", "cancelled"] as const;
type Status = (typeof STATUSES)[number];
const sel = "h-9 rounded-md border bg-background px-2 text-sm";

function useInvalidate() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["admin-matches"] });
    qc.invalidateQueries({ queryKey: ["matches"] });
  };
}

function AdminMatches() {
  const syncFn = useServerFn(adminFootballSync);
  const inv = useInvalidate();
  const sync = useMutation({
    mutationFn: () => syncFn({ data: { full: true } }),
    onSuccess: (result) => {
      inv();
      if (result.errors.length) toast.error(result.errors.join("; "));
      else toast.success(`Mechi ${result.upserted} · Masoko ${result.odds}`);
    },
    onError: (error) => toast.error(errMsg(error)),
  });
  const [status, setStatus] = useState<Status | "all">("all");
  const [search, setSearch] = useState("");
  const q = useQuery({
    queryKey: ["admin-matches", status],
    queryFn: async () => {
      let r = supabase
        .from("matches")
        .select(MATCH_SELECT)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(300);
      if (status !== "all") r = r.eq("status", status);
      const { data, error } = await r;
      if (error) throw error;
      return data as unknown as MatchRow[];
    },
  });
  const rows = (q.data ?? []).filter(
    (m) =>
      !search ||
      `${m.home.name} ${m.away.name} ${m.league.name}`.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <PageTitle
          title="Matches & Odds"
          sub="Create, publish, suspend, settle and remove matches."
        />
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={sync.isPending} onClick={() => sync.mutate()}>
            {sync.isPending ? "Inaleta mechi…" : "Leta mechi na odds"}
          </Button>
          <NewFixturesDialog />
        </div>
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        <select
          className={sel}
          value={status}
          onChange={(e) => setStatus(e.target.value as Status | "all")}
        >
          <option value="all">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <Input
          className="max-w-xs bg-card"
          placeholder="Search team or league"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      {q.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {q.error && <p className="text-destructive">{errMsg(q.error)}</p>}
      <div className="space-y-2">
        {rows.map((m) => (
          <MatchRowAdmin key={m.id} m={m} />
        ))}
        {!q.isLoading && rows.length === 0 && (
          <p className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">
            No matches.
          </p>
        )}
      </div>
    </div>
  );
}

function MatchRowAdmin({ m }: { m: MatchRow }) {
  const [open, setOpen] = useState(false);
  const inv = useInvalidate();
  const update = useMutation({
    mutationFn: async (
      patch: Partial<{
        status: Status;
        published: boolean;
        featured: boolean;
        minute: number | null;
        home_score: number | null;
        away_score: number | null;
        kickoff_at: string;
      }>,
    ) => {
      const { data, error } = await supabase
        .from("matches")
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq("id", m.id)
        .select("id")
        .single();
      if (error) throw error;
      if (!data) throw new Error("Mechi haijahifadhiwa; hakikisha umeingia kama admin.");
    },
    onSuccess: () => {
      toast.success("Match updated");
      inv();
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const del = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("matches").delete().eq("id", m.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Match removed");
      inv();
    },
    onError: (e) =>
      toast.error(
        errMsg(e).includes("foreign key")
          ? "Match has bets — cancel or suspend it instead of deleting."
          : errMsg(e),
      ),
  });

  return (
    <div className="rounded-xl border bg-card">
      <div className="flex flex-wrap items-center gap-3 p-3">
        <Button
          variant="ghost"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="h-auto flex min-w-0 flex-1 items-center justify-start gap-2 whitespace-normal p-0 text-left"
        >
          {open ? (
            <ChevronUp className="size-4 shrink-0" />
          ) : (
            <ChevronDown className="size-4 shrink-0" />
          )}
          <div className="min-w-0">
            <p className="truncate font-semibold">
              {m.home.name} vs {m.away.name}{" "}
              {m.home_score != null && (
                <span className="text-muted-foreground">
                  ({m.home_score}-{m.away_score})
                </span>
              )}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {m.league.sport.icon} {m.league.name} · {kickoff(m.kickoff_at)}
            </p>
          </div>
        </Button>
        <StatusBadge status={m.status} />
        {!m.published && <span className="text-xs font-bold text-muted-foreground">HIDDEN</span>}
      </div>
      <LiveMatchControls
        key={`${m.id}-${m.home_score}-${m.away_score}-${m.minute}`}
        match={m}
        busy={update.isPending}
        onSave={(p) => update.mutate(p)}
      />
      {open && (
        <div className="space-y-4 border-t p-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <Label>Status</Label>
              <select
                className={`${sel} w-full`}
                value={m.status}
                onChange={(e) => update.mutate({ status: e.target.value as Status })}
              >
                {STATUSES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Kick-off</Label>
              <Input
                type="datetime-local"
                defaultValue={toLocalInput(m.kickoff_at)}
                onBlur={(e) =>
                  e.target.value &&
                  e.target.value !== toLocalInput(m.kickoff_at) &&
                  update.mutate({ kickoff_at: new Date(e.target.value).toISOString() })
                }
              />
            </div>
            <div className="flex items-center gap-2 pt-6">
              <Switch
                checked={m.published}
                onCheckedChange={(v) => update.mutate({ published: v })}
              />{" "}
              Published
            </div>
            <div className="flex items-center gap-2 pt-6">
              <Switch
                checked={m.featured}
                onCheckedChange={(v) => update.mutate({ featured: v })}
              />{" "}
              Featured
            </div>
          </div>
          <SettleMatch m={m} />
          <div className="space-y-2">
            <h3 className="font-display text-lg font-bold uppercase">Markets & odds</h3>
            {m.markets
              .sort((a, b) => a.sort - b.sort)
              .map((k) => (
                <MarketEditor key={k.id} k={k} />
              ))}
            <NewMarket matchId={m.id} />
          </div>
          <MatchChangeLog m={m} />
          <Button
            variant="destructive"
            size="sm"
            onClick={() => confirm("Remove this match permanently?") && del.mutate()}
          >
            <Trash2 /> Remove match
          </Button>
        </div>
      )}
    </div>
  );
}

function toLocalInput(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function SettleMatch({ m }: { m: MatchRow }) {
  const inv = useInvalidate();
  const [h, setH] = useState("");
  const [a, setA] = useState("");
  const settle = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("settle_match", {
        _match_id: m.id,
        _home: Number(h),
        _away: Number(a),
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (n) => {
      toast.success(`Result saved. ${n} bet(s) settled.`);
      inv();
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <div className="flex flex-wrap items-end gap-2 rounded-lg border border-gold bg-gold/10 p-2">
      <span className="w-full text-xs font-semibold">
        Enter the VERIFIED final score → match is marked finished and every slip is settled
        automatically (winners are paid once to their wallet). Auto-settles: 1X2 / Match Result,
        Double Chance, Correct Score, Over/Under X.5, Both Teams To Score. Other markets: tick
        winners below.
      </span>
      <Input
        className="w-16 bg-card"
        value={h}
        onChange={(e) => setH(e.target.value.replace(/\D/g, ""))}
        placeholder="H"
      />
      <span>-</span>
      <Input
        className="w-16 bg-card"
        value={a}
        onChange={(e) => setA(e.target.value.replace(/\D/g, ""))}
        placeholder="A"
      />
      <Button
        size="sm"
        variant="gold"
        disabled={!h || !a || settle.isPending}
        onClick={() =>
          confirm(`Settle ${m.home.name} ${h}-${a} ${m.away.name}?`) && settle.mutate()
        }
      >
        Settle match
      </Button>
    </div>
  );
}

function MarketEditor({ k }: { k: Market }) {
  const inv = useInvalidate();
  const [prices, setPrices] = useState<Record<string, string>>(
    Object.fromEntries(k.odds.map((o) => [o.id, String(o.price)])),
  );
  const [winners, setWinners] = useState<string[]>([]);
  const run = async (fn: () => PromiseLike<{ error: unknown }>, msg: string) => {
    const { error } = await fn();
    if (error) toast.error(errMsg(error));
    else {
      toast.success(msg);
      inv();
    }
  };
  const saveOdds = () =>
    run(async () => {
      for (const o of k.odds) {
        const p = Number(prices[o.id]);
        if (!(p >= 1.01)) return { error: { message: `Invalid price for ${o.label}` } };
        if (p !== Number(o.price)) {
          const { error } = await supabase
            .from("odds")
            .update({ price: p, updated_at: new Date().toISOString() })
            .eq("id", o.id);
          if (error) return { error };
        }
      }
      return { error: null };
    }, "Odds updated");

  return (
    <div className="rounded-lg border p-2">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <b className="text-sm">{k.name}</b>
        <StatusBadge status={k.status} />
        <div className="ml-auto flex gap-1">
          {k.status !== "settled" && (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                run(
                  () =>
                    supabase
                      .from("markets")
                      .update({ status: k.status === "open" ? "suspended" : "open" })
                      .eq("id", k.id),
                  "Market updated",
                )
              }
            >
              {k.status === "open" ? "Suspend" : "Open"}
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              confirm("Delete market?") &&
              run(() => supabase.from("markets").delete().eq("id", k.id), "Market deleted")
            }
          >
            <Trash2 />
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {k.odds.map((o) => (
          <label key={o.id} className="flex items-center gap-1 rounded-md bg-muted p-1.5 text-sm">
            <input
              type="checkbox"
              checked={winners.includes(o.id)}
              onChange={(e) =>
                setWinners(
                  e.target.checked ? [...winners, o.id] : winners.filter((w) => w !== o.id),
                )
              }
              title="Mark as winner"
            />
            <span className="font-semibold">{o.label}</span>
            <Input
              className="h-8 w-20 bg-card"
              value={prices[o.id]}
              onChange={(e) => setPrices({ ...prices, [o.id]: e.target.value })}
            />
            {o.result !== "pending" && <StatusBadge status={o.result} />}
          </label>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        <Button size="sm" onClick={saveOdds}>
          Save odds
        </Button>
        <Button
          size="sm"
          variant="gold"
          disabled={!winners.length}
          onClick={() =>
            confirm(
              k.status === "settled"
                ? "This market is already settled. Apply a CORRECTION?"
                : "Settle this market with the ticked winners?",
            ) &&
            run(
              () =>
                supabase.rpc("settle_market", {
                  _market_id: k.id,
                  _winning_odd_ids: winners,
                  _void: false,
                }),
              "Market settled",
            )
          }
        >
          {k.status === "settled" ? "Correct settlement" : "Settle ticked as winners"}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            confirm("Void market and refund legs?") &&
            run(
              () =>
                supabase.rpc("settle_market", {
                  _market_id: k.id,
                  _winning_odd_ids: [],
                  _void: true,
                }),
              "Market voided",
            )
          }
        >
          Void
        </Button>
      </div>
    </div>
  );
}

const PRESETS = [
  { name: "1X2", opts: "1:2.10, X:3.20, 2:3.40" },
  { name: "Double Chance", opts: "1X:1.30, X2:1.60, 12:1.35" },
  {
    name: "Correct Score",
    opts: "0-0:9.00, 1-0:7.50, 1-1:6.50, 2-0:9.50, 2-1:8.50, 2-2:14.00, 3-0:17.00, Other:5.00",
  },
  { name: "Over/Under 2.5", opts: "Over 2.5:1.90, Under 2.5:1.90" },
  { name: "Both Teams To Score", opts: "Yes:1.80, No:1.95" },
  { name: "Half-Time/Full-Time", opts: "1/1:3.20, X/X:5.00, 2/2:6.00" },
];

function NewMarket({ matchId }: { matchId: string }) {
  const inv = useInvalidate();
  const [name, setName] = useState("");
  const [opts, setOpts] = useState("1:2.00, X:3.20, 2:3.50");
  const add = useMutation({
    mutationFn: async () => {
      const parsed = opts.split(",").map((s, i) => {
        const [label, price] = s.split(":").map((x) => x.trim());
        if (!label || !(Number(price) >= 1.01))
          throw new Error(`Invalid option "${s}". Use Label:Price`);
        return { label, price: Number(price), sort: i + 1 };
      });
      if (!name.trim()) throw new Error("Market name required");
      const { data, error } = await supabase
        .from("markets")
        .insert({ match_id: matchId, name: name.trim(), sort: 10 })
        .select("id")
        .single();
      if (error) throw error;
      const { error: e2 } = await supabase
        .from("odds")
        .insert(parsed.map((p) => ({ ...p, market_id: data.id })));
      if (e2) throw e2;
    },
    onSuccess: () => {
      toast.success("Market created");
      setName("");
      inv();
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <div className="flex flex-wrap items-end gap-2 rounded-lg border border-dashed p-2">
      <div className="flex w-full flex-wrap gap-1">
        {PRESETS.map((p) => (
          <Button
            key={p.name}
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setName(p.name);
              setOpts(p.opts);
            }}
          >
            {p.name}
          </Button>
        ))}
      </div>
      <div className="space-y-1">
        <Label>New market</Label>
        <Input
          placeholder="e.g. Double Chance"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="flex-1 space-y-1">
        <Label>Options (Label:Price, …)</Label>
        <Input value={opts} onChange={(e) => setOpts(e.target.value)} />
      </div>
      <Button size="sm" onClick={() => add.mutate()} disabled={add.isPending}>
        <Plus /> Add
      </Button>
    </div>
  );
}
