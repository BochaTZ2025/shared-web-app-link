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
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { dateTime, errMsg, money } from "@/lib/format";
import { TransactionStatement } from "@/components/site/TransactionStatement";
import { signedWalletAdjustment } from "@/lib/wallet-adjustment";

export const Route = createFileRoute("/admin/users")({
  head: () => ({
    meta: [
      ...seo("Admin users", "Manage WinPari customer accounts.").meta,
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Users,
});

function Users() {
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const users = useQuery({
    queryKey: ["admin-users"],
    refetchInterval: 15000,
    queryFn: async () => {
      const [{ data: p, error }, { data: w }, { data: r }] = await Promise.all([
        supabase.from("profiles").select("*").order("created_at", { ascending: false }).limit(1000),
        supabase.from("wallets").select("user_id,balance"),
        supabase.from("user_roles").select("user_id,role"),
      ]);
      if (error) throw error;
      return (p ?? []).map((u) => ({
        ...u,
        balance: w?.find((x) => x.user_id === u.id)?.balance ?? 0,
        roles: r?.filter((x) => x.user_id === u.id).map((x) => x.role) ?? [],
      }));
    },
  });
  const rows = (users.data ?? []).filter(
    (u) =>
      !q ||
      [u.full_name, u.email, u.phone].some((x) =>
        (x ?? "").toLowerCase().includes(q.toLowerCase()),
      ),
  );
  const selected = users.data?.find((u) => u.id === openId);

  return (
    <div>
      <PageTitle title="Users" sub={`${users.data?.length ?? 0} registered accounts`} />
      <Input
        className="mb-3 max-w-sm bg-card"
        placeholder="Search name, email or phone"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {users.error && <p className="text-destructive">{errMsg(users.error)}</p>}
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
            <tr>
              <th className="p-2">Name</th>
              <th className="p-2">Phone</th>
              <th className="p-2">Email</th>
              <th className="p-2">Balance</th>
              <th className="p-2">Status</th>
              <th className="p-2">Registered</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((u) => (
              <tr
                key={u.id}
                className="cursor-pointer hover:bg-muted/50"
                onClick={() => setOpenId(u.id)}
              >
                <td className="p-2 font-semibold">
                  {u.full_name ?? "—"}{" "}
                  {u.roles.includes("admin") && (
                    <span className="ml-1 rounded bg-gold px-1 text-[10px] font-bold text-gold-foreground">
                      ADMIN
                    </span>
                  )}
                  {u.roles.includes("moderator") && (
                    <span className="ml-1 rounded bg-secondary px-1 text-[10px] font-bold">
                      MOD
                    </span>
                  )}
                </td>
                <td className="p-2">{u.phone ?? "—"}</td>
                <td className="p-2">{u.email}</td>
                <td className="p-2">{money(u.balance)}</td>
                <td className="p-2">
                  <StatusBadge status={u.status} />
                </td>
                <td className="p-2 text-xs">{dateTime(u.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Dialog open={!!selected} onOpenChange={(o) => !o && setOpenId(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          {selected && <UserDetail u={selected} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

type U = {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  status: string;
  status_reason: string | null;
  balance: number;
  roles: string[];
};

function UserDetail({ u }: { u: U }) {
  const qc = useQueryClient();
  const { isAdmin } = useAuth();
  const [reason, setReason] = useState("");
  const [adj, setAdj] = useState({ direction: "deduct" as "add" | "deduct", amount: "", note: "" });
  const [adjusting, setAdjusting] = useState(false);
  const detail = useQuery({
    queryKey: ["admin-user", u.id],
    refetchInterval: 15000,
    queryFn: async () => {
      const [b, t, l] = await Promise.all([
        supabase
          .from("bets")
          .select("*")
          .eq("user_id", u.id)
          .order("placed_at", { ascending: false })
          .limit(30),
        supabase
          .from("transactions")
          .select("*")
          .eq("user_id", u.id)
          .order("created_at", { ascending: false })
          .limit(30),
        supabase.from("rg_limits").select("*").eq("user_id", u.id).maybeSingle(),
      ]);
      if (b.error) throw b.error;
      if (t.error) throw t.error;
      if (l.error) throw l.error;
      return { bets: b.data ?? [], tx: t.data ?? [], limits: l.data };
    },
  });
  const [lim, setLim] = useState<{ stake: string; dep: string; excl: string } | null>(null);
  const limits = lim ?? {
    stake: detail.data?.limits?.daily_stake_limit?.toString() ?? "",
    dep: detail.data?.limits?.daily_deposit_limit?.toString() ?? "",
    excl: detail.data?.limits?.self_excluded_until?.slice(0, 10) ?? "",
  };
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["admin-users"] });
    qc.invalidateQueries({ queryKey: ["admin-user", u.id] });
  };
  const run = async (p: PromiseLike<{ error: unknown }>, msg: string) => {
    const { error } = await p;
    if (error) toast.error(errMsg(error));
    else {
      toast.success(msg);
      refresh();
    }
  };
  const adjustBalance = async () => {
    if (adjusting) return;
    try {
      const amount = signedWalletAdjustment({
        ...adj,
        amount: Number(adj.amount),
        balance: Number(u.balance),
      });
      if (
        !confirm(
          `${amount < 0 ? "Punguza" : "Ongeza"} ${money(Math.abs(amount))} kwa ${u.phone ?? u.full_name}?`,
        )
      )
        return;
      let large = false;
      if (Math.abs(amount) >= 500000) {
        if (prompt(`Andika kiasi ${Math.abs(amount)} kuthibitisha:`) !== String(Math.abs(amount)))
          return;
        large = true;
      }
      setAdjusting(true);
      const { error } = await supabase.rpc("admin_wallet_adjust", {
        _user_id: u.id,
        _kind: "cash",
        _amount: amount,
        _reason: "correction",
        _reference: crypto.randomUUID(),
        _note: adj.note.trim(),
        _confirm_large: large,
      });
      if (error) throw error;
      toast.success("Salio limerekebishwa; mabadiliko yamehifadhiwa.");
      setAdj({ ...adj, amount: "", note: "" });
      refresh();
      await qc.invalidateQueries({ queryKey: ["wallet"] });
      await qc.invalidateQueries({ queryKey: ["admin-w", u.id] });
      await qc.invalidateQueries({ queryKey: ["admin-w-adj", u.id] });
    } catch (error) {
      toast.error(errMsg(error));
    } finally {
      setAdjusting(false);
    }
  };

  return (
    <div className="space-y-4">
      <DialogHeader>
        <DialogTitle>{u.full_name ?? u.email}</DialogTitle>
      </DialogHeader>
      <div className="grid grid-cols-2 gap-2 text-sm">
        <div>
          Email
          <br />
          <b>{u.email}</b>
        </div>
        <div>
          Phone
          <br />
          <b>{u.phone ?? "—"}</b>
        </div>
        <div>
          Balance
          <br />
          <b>{money(u.balance)}</b>
        </div>
        <div>
          Status
          <br />
          <StatusBadge status={u.status} />{" "}
          {u.status_reason && (
            <span className="text-xs text-muted-foreground">{u.status_reason}</span>
          )}
        </div>
      </div>
      {isAdmin && (
        <>
          <div className="space-y-2 rounded-lg border p-3">
            <Label>Account status (reason is recorded in the audit log)</Label>
            <Input
              placeholder="Reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            {u.status === "active" ? (
              <Button
                variant="destructive"
                size="sm"
                disabled={reason.length < 3}
                onClick={() =>
                  run(
                    supabase.rpc("admin_set_user_status", {
                      _user_id: u.id,
                      _status: "suspended",
                      _reason: reason,
                    }),
                    "User suspended",
                  )
                }
              >
                Suspend
              </Button>
            ) : (
              <Button
                size="sm"
                disabled={reason.length < 3}
                onClick={() =>
                  run(
                    supabase.rpc("admin_set_user_status", {
                      _user_id: u.id,
                      _status: "active",
                      _reason: reason,
                    }),
                    "User reactivated",
                  )
                }
              >
                Reactivate
              </Button>
            )}
          </div>
          <div className="flex flex-wrap gap-2 rounded-lg border p-3">
            <Label className="w-full">Roles</Label>
            {(["admin", "moderator"] as const).map((r) => (
              <Button
                key={r}
                size="sm"
                variant={u.roles.includes(r) ? "default" : "outline"}
                onClick={() =>
                  run(
                    supabase.rpc("admin_set_role", {
                      _user_id: u.id,
                      _role: r,
                      _grant: !u.roles.includes(r),
                    }),
                    "Roles updated",
                  )
                }
              >
                {u.roles.includes(r) ? `✓ ${r}` : `Make ${r}`}
              </Button>
            ))}
          </div>
          <div className="space-y-2 rounded-lg border p-3">
            <Label>Responsible-gambling limits</Label>
            <div className="grid grid-cols-3 gap-2">
              <Input
                placeholder="Daily stake"
                value={limits.stake}
                onChange={(e) => setLim({ ...limits, stake: e.target.value.replace(/\D/g, "") })}
              />
              <Input
                placeholder="Daily deposit"
                value={limits.dep}
                onChange={(e) => setLim({ ...limits, dep: e.target.value.replace(/\D/g, "") })}
              />
              <Input
                type="date"
                value={limits.excl}
                onChange={(e) => setLim({ ...limits, excl: e.target.value })}
                title="Self-excluded until"
              />
            </div>
            <Button
              size="sm"
              onClick={() =>
                run(
                  supabase.from("rg_limits").upsert({
                    user_id: u.id,
                    daily_stake_limit: limits.stake ? Number(limits.stake) : null,
                    daily_deposit_limit: limits.dep ? Number(limits.dep) : null,
                    self_excluded_until: limits.excl ? new Date(limits.excl).toISOString() : null,
                    updated_at: new Date().toISOString(),
                  }),
                  "Limits saved",
                )
              }
            >
              Save limits
            </Button>
          </div>
          <div className="space-y-2 rounded-lg border p-3">
            <Label>Rekebisha salio · {money(u.balance)}</Label>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant={adj.direction === "deduct" ? "destructive" : "outline"}
                aria-pressed={adj.direction === "deduct"}
                disabled={adjusting}
                onClick={() => setAdj({ ...adj, direction: "deduct" })}
              >
                − Punguza
              </Button>
              <Button
                size="sm"
                variant={adj.direction === "add" ? "default" : "outline"}
                aria-pressed={adj.direction === "add"}
                disabled={adjusting}
                onClick={() => setAdj({ ...adj, direction: "add" })}
              >
                + Ongeza
              </Button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <Input
                aria-label="Kiasi cha marekebisho"
                placeholder="Kiasi (TZS)"
                inputMode="numeric"
                disabled={adjusting}
                value={adj.amount}
                onChange={(e) => setAdj({ ...adj, amount: e.target.value.replace(/\D/g, "") })}
              />
              <Input
                aria-label="Sababu ya marekebisho"
                placeholder="Sababu"
                maxLength={1000}
                disabled={adjusting}
                value={adj.note}
                onChange={(e) => setAdj({ ...adj, note: e.target.value })}
              />
            </div>
            <Button
              size="sm"
              variant={adj.direction === "deduct" ? "destructive" : "default"}
              disabled={adjusting || !adj.amount || adj.note.trim().length < 3}
              onClick={adjustBalance}
            >
              {adjusting
                ? "Inahifadhi…"
                : adj.direction === "deduct"
                  ? "Thibitisha kupunguza salio"
                  : "Thibitisha kuongeza salio"}
            </Button>
          </div>
        </>
      )}
      <div>
        <h3 className="font-display text-lg font-bold uppercase">Recent bets</h3>
        <div className="divide-y text-sm">
          {detail.data?.bets.map((b) => (
            <div key={b.id} className="flex justify-between py-1.5">
              <span>
                {b.bet_type} · {money(b.stake)} @ {Number(b.total_odds).toFixed(2)}
              </span>
              <StatusBadge status={b.status} />
            </div>
          ))}
          {detail.data?.bets.length === 0 && <p className="text-muted-foreground">No bets.</p>}
        </div>
      </div>
      <TransactionStatement
        rows={detail.data?.tx ?? []}
        loading={detail.isLoading}
        error={detail.error ? errMsg(detail.error) : undefined}
      />
    </div>
  );
}
