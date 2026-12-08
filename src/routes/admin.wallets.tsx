import { seo } from "@/lib/seo";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { PageTitle } from "@/components/site/RequireAuth";
import { StatusBadge } from "@/components/site/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { dateTime, errMsg, money } from "@/lib/format";

export const Route = createFileRoute("/admin/wallets")({
  head: () => ({
    meta: [
      ...seo("Admin wallets", "Manage WinPari wallet adjustments.").meta,
      { name: "robots", content: "noindex" },
    ],
  }),
  component: WalletsPage,
});

const REASONS = ["correction", "promotion", "refund", "goodwill", "chargeback", "other"] as const;
const sel = "h-9 w-full rounded-md border bg-background px-2 text-sm";

function WalletsPage() {
  const { user, isAdmin } = useAuth();
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const users = useQuery({
    queryKey: ["admin-wallet-search", q],
    enabled: isAdmin,
    queryFn: async () => {
      let r = supabase
        .from("profiles")
        .select("id,full_name,email,phone,status")
        .order("created_at", { ascending: false })
        .limit(25);
      const s = q.trim().replace(/[%,()]/g, "");
      if (s) r = r.or(`full_name.ilike.%${s}%,email.ilike.%${s}%,phone.ilike.%${s}%`);
      return (await r).data ?? [];
    },
  });
  if (!isAdmin)
    return <p className="text-muted-foreground">Only administrators can manage wallets.</p>;
  return (
    <div className="space-y-5">
      <PageTitle
        title="Wallet Management"
        sub="Audited balance adjustments. Every change is recorded with admin, reference, and previous/new balance."
      />
      {user && <UserWallet userId={user.id} title="Akaunti yangu (admin)" readOnly />}
      <div className="rounded-xl border bg-card p-3">
        <Input
          placeholder="Tafuta kwa jina, simu au email"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="mt-2 divide-y text-sm">
          {users.data?.map((u) => (
            <button
              key={u.id}
              onClick={() => setPicked(u.id)}
              className={`flex w-full justify-between py-2 text-left ${picked === u.id ? "font-bold text-primary" : ""}`}
            >
              <span>
                {u.full_name ?? "—"}{" "}
                <span className="text-xs text-muted-foreground">
                  {u.phone ?? u.email?.split("@")[0]}
                </span>
              </span>
              <StatusBadge status={u.status} />
            </button>
          ))}
        </div>
      </div>
      {picked && <UserWallet key={picked} userId={picked} title="Mtumiaji aliyechaguliwa" />}
    </div>
  );
}

function UserWallet({
  userId,
  title,
  readOnly,
}: {
  userId: string;
  title: string;
  readOnly?: boolean;
}) {
  const qc = useQueryClient();
  const w = useQuery({
    queryKey: ["admin-w", userId],
    refetchInterval: 15000,
    queryFn: async () =>
      (await supabase.from("wallets").select("*").eq("user_id", userId).single()).data,
  });
  const tx = useQuery({
    queryKey: ["admin-w-tx", userId],
    refetchInterval: 15000,
    queryFn: async () =>
      (
        await supabase
          .from("transactions")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(50)
      ).data ?? [],
  });
  const adj = useQuery({
    queryKey: ["admin-w-adj", userId],
    queryFn: async () =>
      (
        await supabase
          .from("wallet_adjustments")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(20)
      ).data ?? [],
  });
  const [f, setF] = useState({
    kind: "cash",
    dir: "add",
    amount: "",
    reason: "correction",
    reference: "",
    note: "",
  });
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const amt = Math.abs(Number(f.amount));
    if (!(amt > 0)) return void toast.error("Weka kiasi");
    if (f.reference.trim().length < 4) return void toast.error("Reference inahitajika (herufi 4+)");
    const signed = f.dir === "add" ? amt : -amt;
    const label = `${f.dir === "add" ? "ONGEZA" : "PUNGUZA"} ${money(amt)} (${f.kind}) — ${f.reason}`;
    if (!confirm(`Thibitisha: ${label}?`)) return;
    let large = false;
    if (amt >= 500000) {
      const typed = prompt(`Kiasi kikubwa. Andika kiasi ${amt} tena kuthibitisha:`);
      if (typed?.replace(/\D/g, "") !== String(amt))
        return void toast.error("Uthibitisho haukulingana");
      large = true;
    }
    setBusy(true);
    const { error } = await supabase.rpc("admin_wallet_adjust", {
      _user_id: userId,
      _kind: f.kind,
      _amount: signed,
      _reason: f.reason,
      _reference: f.reference.trim(),
      ...(f.note.trim() ? { _note: f.note.trim() } : {}),
      _confirm_large: large,
    });
    setBusy(false);
    if (error) return void toast.error(errMsg(error));
    toast.success("Imerekebishwa");
    setF({ ...f, amount: "", reference: "", note: "" });
    ["admin-w", "admin-w-tx", "admin-w-adj"].forEach((k) =>
      qc.invalidateQueries({ queryKey: [k, userId] }),
    );
  };

  return (
    <div className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="text-lg font-bold uppercase">{title}</h2>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg bg-muted p-2">
          <p className="text-xs text-muted-foreground">Pesa halisi (cash)</p>
          <p className="font-bold">{money(w.data?.balance, w.data?.currency)}</p>
        </div>
        <div className="rounded-lg bg-muted p-2">
          <p className="text-xs text-muted-foreground">Bonus</p>
          <p className="font-bold text-gold">{money(w.data?.bonus_balance, w.data?.currency)}</p>
        </div>
        <div className="rounded-lg bg-muted p-2">
          <p className="text-xs text-muted-foreground">Bonus iliyofungwa</p>
          <p className="font-bold">{money(w.data?.locked_bonus)}</p>
        </div>
      </div>
      {!readOnly && (
        <div className="grid gap-2 sm:grid-cols-3">
          <div>
            <Label>Aina ya salio</Label>
            <select
              className={sel}
              value={f.kind}
              onChange={(e) => setF({ ...f, kind: e.target.value })}
            >
              <option value="cash">Cash (pesa halisi)</option>
              <option value="bonus">Bonus (promo)</option>
              <option value="locked_bonus">Locked bonus</option>
            </select>
          </div>
          <div>
            <Label>Ongeza / Punguza</Label>
            <select
              className={sel}
              value={f.dir}
              onChange={(e) => setF({ ...f, dir: e.target.value })}
            >
              <option value="add">Ongeza (+)</option>
              <option value="deduct">Punguza (−)</option>
            </select>
          </div>
          <div>
            <Label>Kiasi (TZS)</Label>
            <Input
              inputMode="numeric"
              value={f.amount}
              onChange={(e) => setF({ ...f, amount: e.target.value.replace(/\D/g, "") })}
            />
          </div>
          <div>
            <Label>Sababu</Label>
            <select
              className={sel}
              value={f.reason}
              onChange={(e) => setF({ ...f, reason: e.target.value })}
            >
              {REASONS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </div>
          <div>
            <Label>Reference (ya kipekee)</Label>
            <Input
              value={f.reference}
              onChange={(e) => setF({ ...f, reference: e.target.value })}
              placeholder="mf. TICKET-1042"
            />
          </div>
          <div>
            <Label>Maelezo</Label>
            <Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
          </div>
          <Button className="sm:col-span-3" disabled={busy} onClick={submit}>
            Thibitisha marekebisho
          </Button>
        </div>
      )}
      {(adj.data?.length ?? 0) > 0 && (
        <div className="text-xs">
          <p className="mb-1 font-bold">Marekebisho</p>
          {adj.data!.map((a) => (
            <p key={a.id} className="border-b py-1">
              {dateTime(a.created_at)} · {a.kind} {money(a.amount)} · {a.reason} · {a.reference} ·{" "}
              {money(a.prev_balance)} → {money(a.new_balance)}
            </p>
          ))}
        </div>
      )}
      <div className="max-h-72 overflow-y-auto text-xs">
        <p className="mb-1 font-bold">Miamala</p>
        {tx.data?.map((t) => (
          <div key={t.id} className="flex justify-between border-b py-1">
            <span>
              {dateTime(t.created_at)} · {t.type} · {t.provider}
            </span>
            <span className={Number(t.amount) < 0 ? "text-destructive" : "text-primary"}>
              {money(t.amount)} <StatusBadge status={t.status} />
            </span>
          </div>
        ))}
        {tx.data?.length === 0 && <p className="text-muted-foreground">Hakuna miamala.</p>}
      </div>
    </div>
  );
}
