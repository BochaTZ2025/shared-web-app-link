import { seo } from "@/lib/seo";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageTitle } from "@/components/site/RequireAuth";
import { StatusBadge } from "@/components/site/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { errMsg } from "@/lib/format";

export const Route = createFileRoute("/admin/bonuses")({
  head: () => ({
    meta: [
      ...seo("Admin bonuses", "Manage WinPari bonus campaigns.").meta,
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminBonuses,
});

const KINDS = {
  welcome: "Welcome bonus",
  deposit: "Deposit bonus (%)",
  promo_code: "Promo code",
  free_bet: "Free bet",
} as const;
type Kind = keyof typeof KINDS;
const sel = "h-9 w-full rounded-md border bg-background px-2 text-sm";
const tsh = (n: number | string | null | undefined) => `TSh ${Number(n ?? 0).toLocaleString()}`;

const empty = {
  kind: "welcome" as Kind,
  title: "",
  description: "",
  terms: "",
  promo_code: "",
  fixed_amount: "0",
  deposit_pct: "0",
  min_deposit: "0",
  max_bonus: "0",
  wagering_multiplier: "1",
  expiry_days: "7",
  claim_limit: "",
  eligible_group: "all",
  starts_at: "",
  ends_at: "",
};

function AdminBonuses() {
  const qc = useQueryClient();
  const campaigns = useQuery({
    queryKey: ["admin-campaigns"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("bonus_campaigns")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const ledger = useQuery({
    queryKey: ["admin-bonus-ledger", status],
    queryFn: async () => {
      let r = supabase
        .from("bonus_claims")
        .select("*, bonus_campaigns(title,kind)")
        .order("created_at", { ascending: false })
        .limit(300);
      if (status !== "all") r = r.eq("status", status);
      const { data, error } = await r;
      if (error) throw error;
      const ids = [...new Set(data.map((d) => d.user_id))];
      const { data: profs } = ids.length
        ? await supabase.from("profiles").select("id,full_name,phone").in("id", ids)
        : { data: [] };
      const pm = new Map((profs ?? []).map((p) => [p.id, p]));
      return data.map((d) => ({ ...d, profile: pm.get(d.user_id) }));
    },
  });
  const toggle = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      const { error } = await supabase
        .from("bonus_campaigns")
        .update({ active, updated_at: new Date().toISOString() })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-campaigns"] }),
    onError: (e) => toast.error(errMsg(e)),
  });
  const cancel = useMutation({
    mutationFn: async (id: string) => {
      const reason = prompt("Reason for cancelling this bonus?");
      if (!reason) throw new Error("Cancelled");
      const { error } = await supabase.rpc("admin_cancel_bonus", {
        _claim_id: id,
        _reason: reason,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Bonus cancelled");
      qc.invalidateQueries({ queryKey: ["admin-bonus-ledger"] });
    },
    onError: (e) => errMsg(e) !== "Cancelled" && toast.error(errMsg(e)),
  });
  const rows = (ledger.data ?? []).filter(
    (r) =>
      !search ||
      `${r.profile?.full_name ?? ""} ${r.profile?.phone ?? ""} ${r.bonus_campaigns?.title ?? ""}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <PageTitle
          title="Bonuses & Promotions"
          sub="Bonuses are credited on the server to the separate bonus balance. They move to cash only after wagering is complete."
        />
        <CampaignDialog />
      </div>

      <section className="space-y-2">
        <h2 className="font-bold">Campaigns</h2>
        {campaigns.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {campaigns.error && <p className="text-destructive">{errMsg(campaigns.error)}</p>}
        {campaigns.data?.length === 0 && (
          <p className="rounded-xl bg-card p-4 text-sm text-muted-foreground">
            No campaigns yet. Nothing is advertised to players until you create and enable one.
          </p>
        )}
        <div className="grid gap-2 md:grid-cols-2">
          {campaigns.data?.map((c) => (
            <div key={c.id} className="rounded-xl border bg-card p-3">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold uppercase text-muted-foreground">
                    {KINDS[c.kind as Kind]}
                    {c.promo_code ? ` · ${c.promo_code}` : ""}
                  </p>
                  <p className="font-bold">{c.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {c.kind === "deposit" ? `${c.deposit_pct}% of deposit` : tsh(c.fixed_amount)}
                    {Number(c.max_bonus) > 0 && ` · max ${tsh(c.max_bonus)}`}
                    {Number(c.min_deposit) > 0 && ` · min deposit ${tsh(c.min_deposit)}`}
                    {` · wager x${c.wagering_multiplier} · ${c.expiry_days}d`}
                    {c.claim_limit ? ` · limit ${c.claim_limit}` : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {c.starts_at ? new Date(c.starts_at).toLocaleDateString() : "Any time"} →{" "}
                    {c.ends_at ? new Date(c.ends_at).toLocaleDateString() : "no end"}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <Switch
                    checked={c.active}
                    onCheckedChange={(v) => toggle.mutate({ id: c.id, active: v })}
                    aria-label="Enabled"
                  />
                  <CampaignDialog existing={c} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="font-bold">Bonus ledger</h2>
        <div className="flex flex-wrap gap-2">
          <select
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            {["all", "active", "completed", "expired", "cancelled"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <Input
            className="max-w-xs bg-card"
            placeholder="Search user or campaign"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="p-2">User</th>
                <th className="p-2">Campaign</th>
                <th className="p-2">Qualifying deposit</th>
                <th className="p-2">Bonus</th>
                <th className="p-2">Wagering</th>
                <th className="p-2">Status</th>
                <th className="p-2">Date</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t">
                  <td className="p-2">
                    {r.profile?.full_name ?? "—"}
                    <div className="text-xs text-muted-foreground">{r.profile?.phone}</div>
                  </td>
                  <td className="p-2">{r.bonus_campaigns?.title}</td>
                  <td className="p-2">
                    {Number(r.qualifying_amount) > 0 ? tsh(r.qualifying_amount) : "—"}
                  </td>
                  <td className="p-2 font-semibold">{tsh(r.amount)}</td>
                  <td className="p-2">{tsh(r.wagering_required)}</td>
                  <td className="p-2">
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="p-2 text-xs">{new Date(r.created_at).toLocaleString()}</td>
                  <td className="p-2">
                    {r.status === "active" && (
                      <Button size="sm" variant="outline" onClick={() => cancel.mutate(r.id)}>
                        Cancel
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
              {!ledger.isLoading && rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="p-4 text-center text-muted-foreground">
                    No bonuses claimed yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

type Campaign = { id: string } & Record<string, unknown>;
const toLocal = (v: unknown) => (v ? new Date(String(v)).toISOString().slice(0, 16) : "");

function CampaignDialog({ existing }: { existing?: Campaign }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const init = existing
    ? Object.fromEntries(
        Object.keys(empty).map((k) => [
          k,
          k === "starts_at" || k === "ends_at"
            ? toLocal(existing[k])
            : existing[k] == null
              ? ""
              : String(existing[k]),
        ]),
      )
    : empty;
  const [f, setF] = useState(init as typeof empty);
  const set = (k: keyof typeof empty) => (e: { target: { value: string } }) =>
    setF({ ...f, [k]: e.target.value });
  const save = useMutation({
    mutationFn: async () => {
      if (f.title.trim().length < 3) throw new Error("Title is required");
      if (f.terms.trim().length < 10)
        throw new Error("Write the terms players will see before claiming");
      if (f.kind === "promo_code" && !/^[A-Z0-9]{3,20}$/i.test(f.promo_code.trim()))
        throw new Error("Promo code: 3–20 letters/numbers");
      if (f.kind === "deposit" && !(Number(f.deposit_pct) > 0))
        throw new Error("Deposit percentage required");
      if (f.kind !== "deposit" && !(Number(f.fixed_amount) > 0))
        throw new Error("Bonus amount required");
      if (f.starts_at && f.ends_at && f.ends_at <= f.starts_at)
        throw new Error("End date must be after start date");
      const row = {
        kind: f.kind,
        title: f.title.trim(),
        description: f.description.trim() || null,
        terms: f.terms.trim(),
        promo_code: f.kind === "promo_code" ? f.promo_code.trim().toUpperCase() : null,
        fixed_amount: Number(f.fixed_amount) || 0,
        deposit_pct: Number(f.deposit_pct) || 0,
        min_deposit: Number(f.min_deposit) || 0,
        max_bonus: Number(f.max_bonus) || 0,
        wagering_multiplier: Number(f.wagering_multiplier) || 0,
        expiry_days: Math.max(1, Number(f.expiry_days) || 7),
        claim_limit: f.claim_limit ? Number(f.claim_limit) : null,
        eligible_group: f.eligible_group,
        starts_at: f.starts_at ? new Date(f.starts_at).toISOString() : null,
        ends_at: f.ends_at ? new Date(f.ends_at).toISOString() : null,
        updated_at: new Date().toISOString(),
      };
      const { error } = existing
        ? await supabase.from("bonus_campaigns").update(row).eq("id", existing.id)
        : await supabase.from("bonus_campaigns").insert(row);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Campaign saved");
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["admin-campaigns"] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {existing ? (
          <Button size="sm" variant="outline">
            Edit
          </Button>
        ) : (
          <Button>
            <Plus /> New campaign
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{existing ? "Edit campaign" : "New campaign"}</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2 space-y-1">
            <Label>Type</Label>
            <select className={sel} value={f.kind} onChange={set("kind")}>
              {Object.entries(KINDS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="col-span-2 space-y-1">
            <Label>Title</Label>
            <Input value={f.title} onChange={set("title")} />
          </div>
          <div className="col-span-2 space-y-1">
            <Label>Short description</Label>
            <Input value={f.description} onChange={set("description")} />
          </div>
          {f.kind === "promo_code" && (
            <div className="col-span-2 space-y-1">
              <Label>Promo code</Label>
              <Input value={f.promo_code} onChange={set("promo_code")} />
            </div>
          )}
          {f.kind === "deposit" ? (
            <div className="space-y-1">
              <Label>Deposit %</Label>
              <Input inputMode="decimal" value={f.deposit_pct} onChange={set("deposit_pct")} />
            </div>
          ) : (
            <div className="space-y-1">
              <Label>Bonus amount (TSh)</Label>
              <Input inputMode="decimal" value={f.fixed_amount} onChange={set("fixed_amount")} />
            </div>
          )}
          <div className="space-y-1">
            <Label>Max bonus (0 = none)</Label>
            <Input inputMode="decimal" value={f.max_bonus} onChange={set("max_bonus")} />
          </div>
          <div className="space-y-1">
            <Label>Min qualifying deposit</Label>
            <Input inputMode="decimal" value={f.min_deposit} onChange={set("min_deposit")} />
          </div>
          <div className="space-y-1">
            <Label>Wagering (x bonus)</Label>
            <Input
              inputMode="decimal"
              value={f.wagering_multiplier}
              onChange={set("wagering_multiplier")}
            />
          </div>
          <div className="space-y-1">
            <Label>Expires after (days)</Label>
            <Input inputMode="numeric" value={f.expiry_days} onChange={set("expiry_days")} />
          </div>
          <div className="space-y-1">
            <Label>Total claim limit</Label>
            <Input
              inputMode="numeric"
              placeholder="unlimited"
              value={f.claim_limit}
              onChange={set("claim_limit")}
            />
          </div>
          <div className="col-span-2 space-y-1">
            <Label>Eligible players</Label>
            <select className={sel} value={f.eligible_group} onChange={set("eligible_group")}>
              <option value="all">All players</option>
              <option value="new_users">New players (no bets yet)</option>
              <option value="depositors">Players with a qualifying deposit</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label>Starts</Label>
            <Input type="datetime-local" value={f.starts_at} onChange={set("starts_at")} />
          </div>
          <div className="space-y-1">
            <Label>Ends</Label>
            <Input type="datetime-local" value={f.ends_at} onChange={set("ends_at")} />
          </div>
          <div className="col-span-2 space-y-1">
            <Label>Terms shown to players</Label>
            <Textarea rows={4} value={f.terms} onChange={set("terms")} />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          New campaigns start disabled. Turn them on from the list when ready.
        </p>
        <Button onClick={() => save.mutate()} disabled={save.isPending}>
          Save
        </Button>
      </DialogContent>
    </Dialog>
  );
}
