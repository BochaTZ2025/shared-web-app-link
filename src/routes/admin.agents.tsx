import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Plus, Pencil } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { type Agent, type Deposit } from "@/lib/agents";
import { seo } from "@/lib/seo";
import { money, errMsg, dateTime } from "@/lib/format";
import { AgentReport } from "@/components/site/AgentReport";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { setAgentDemo } from "@/lib/withdrawals.functions";

export const Route = createFileRoute("/admin/agents")({
  head: () =>
    seo(
      "Agent Management",
      "Simamia mawakala, promo codes, viwango na malipo ya kamisheni WinPari.",
    ),
  component: AgentManagement,
});
function AgentManagement() {
  const { isAdmin } = useAuth();
  return isAdmin ? <Management /> : <p>Admin pekee anaweza kusimamia mawakala.</p>;
}
function Management() {
  const qc = useQueryClient();
  const saveDemo = useServerFn(setAgentDemo);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<{
    user: string;
    code: string;
    rate: string;
    status: string;
  } | null>(null);
  const [action, setAction] = useState<{ deposit: Deposit; status: string } | null>(null);
  const [note, setNote] = useState("");
  const agents = useQuery({
    queryKey: ["admin-agents"],
    refetchInterval: 15000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_list_agents");
      if (error) throw error;
      const rows = data as unknown as Omit<Agent, "is_demo">[];
      const ids = rows.map((a) => a.user_id);
      const { data: wallets, error: walletError } = await supabase
        .from("wallets")
        .select("user_id,is_demo")
        .in("user_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
      if (walletError) throw walletError;
      return rows.map((a) => ({
        ...a,
        is_demo: !!wallets?.find((w) => w.user_id === a.user_id)?.is_demo,
      }));
    },
  });
  const users = useQuery({
    queryKey: ["agent-candidates"],
    enabled: !!form,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id,phone,full_name")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const audit = useQuery({
    queryKey: ["commission-audit"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("commission_audit_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data;
    },
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["admin-agents"] });
    qc.invalidateQueries({ queryKey: ["agent-details"] });
    qc.invalidateQueries({ queryKey: ["agent-earnings"] });
    qc.invalidateQueries({ queryKey: ["commission-audit"] });
    qc.invalidateQueries({ queryKey: ["agent-dashboard"] });
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setBusy(true);
    try {
      const { error } = await supabase.rpc("admin_upsert_agent", {
        _user_id: form.user,
        _promo_code: form.code,
        _commission_pct: Number(form.rate),
        _status: form.status,
      });
      if (error) throw error;
      setForm(null);
      refresh();
      toast.success("Agent amehifadhiwa");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const reset = async (a: Agent) => {
    if (!confirm(`Anza hesabu ya kamisheni upya kwa ${a.promo_code}? Historia itabaki.`)) return;
    setBusy(true);
    try {
      const { error } = await supabase.rpc(
        "admin_reset_agent_commission" as never,
        { _user_id: a.user_id } as never,
      );
      if (error) throw error;
      refresh();
      toast.success("Hesabu ya kamisheni imeanza upya");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const toggleDemo = async (a: Agent) => {
    if (
      !confirm(
        a.is_demo
          ? `Ondoa DEMO kwa ${a.promo_code}? Malipo mapya yatafuata uthibitisho wa mtandao.`
          : `Weka ${a.promo_code} kuwa DEMO? Idhini za kutoa hela zitaonyeshwa DEMO bila kutuma pesa halisi.`,
      )
    )
      return;
    setBusy(true);
    try {
      await saveDemo({ data: { userId: a.user_id, isDemo: !a.is_demo } });
      refresh();
      toast.success(a.is_demo ? "DEMO imeondolewa" : "Agent sasa ni DEMO");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const review = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!action?.deposit.commission_id) return;
    setBusy(true);
    try {
      const { error } = await supabase.rpc("admin_set_commission_status", {
        _id: action.deposit.commission_id,
        _status: action.status,
        _note: note,
      });
      if (error) throw error;
      setAction(null);
      refresh();
      toast.success("Kamisheni imesasishwa");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">AGENT MANAGEMENT</h1>
        <Button onClick={() => setForm({ user: "", code: "", rate: "20", status: "active" })}>
          <Plus className="size-4" /> Ongeza Agent
        </Button>
      </div>
      <Input
        aria-label="Tafuta agent"
        placeholder="Tafuta simu au promo code"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {agents.isLoading && <p>Inapakia mawakala…</p>}
      {agents.error && (
        <p role="alert" className="text-destructive">
          {errMsg(agents.error)}
        </p>
      )}
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-left text-sm">
          <thead className="bg-muted">
            <tr>
              {[
                "Agent",
                "Promo Code",
                "Rate",
                "Status",
                "Registrations",
                "Deposits",
                "Kamisheni",
                "",
              ].map((h, i) => (
                <th key={i} className="p-3">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {agents.data
              ?.filter((a) =>
                `${a.phone} ${a.full_name} ${a.promo_code}`
                  .toLowerCase()
                  .includes(search.toLowerCase()),
              )
              .map((a) => (
                <tr key={a.user_id}>
                  <td className="p-3 whitespace-nowrap">
                    {a.phone}
                    <p className="text-xs">{a.full_name}</p>
                  </td>
                  <td className="p-3">{a.promo_code}</td>
                  <td className="p-3">{a.commission_pct}%</td>
                  <td className="p-3">
                    {a.status}
                    {a.is_demo && <b className="ml-1 text-xs text-primary">DEMO</b>}
                  </td>
                  <td className="p-3">{a.registrations}</td>
                  <td className="p-3 whitespace-nowrap">{money(a.deposit_total)}</td>
                  <td className="p-3 whitespace-nowrap">{money(a.commission_total)}</td>
                  <td className="p-3">
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label={`Badili ${a.promo_code}`}
                      onClick={() =>
                        setForm({
                          user: a.user_id,
                          code: a.promo_code,
                          rate: String(a.commission_pct),
                          status: a.status,
                        })
                      }
                    >
                      <Pencil className="size-4" />
                    </Button>{" "}
                    <Button variant="outline" size="sm" disabled={busy} onClick={() => reset(a)}>
                      Anza upya
                    </Button>{" "}
                    <Button
                      variant={a.is_demo ? "secondary" : "outline"}
                      size="sm"
                      disabled={busy}
                      onClick={() => toggleDemo(a)}
                    >
                      {a.is_demo ? "Ondoa DEMO" : "Weka DEMO"}
                    </Button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
        {agents.data?.length === 0 && (
          <p className="p-4 text-muted-foreground">Hakuna mawakala bado.</p>
        )}
      </div>
      <select
        aria-label="Chagua agent"
        className="h-10 max-w-full rounded-md border bg-card px-3"
        value={selected}
        onChange={(e) => setSelected(e.target.value)}
      >
        <option value="">Agents wote</option>
        {agents.data?.map((a) => (
          <option key={a.user_id} value={a.user_id}>
            {a.promo_code} · {a.phone}
          </option>
        ))}
      </select>
      <Button asChild variant="outline">
        <Link to="/admin/payments">Idhinisha kutoa hela za agent</Link>
      </Button>
      <AgentReport
        agentId={selected || undefined}
        admin
        review={(deposit, status) => {
          setNote("");
          setAction({ deposit, status });
        }}
      />
      <section>
        <h2 className="mb-3 text-xl font-bold">Historia ya mabadiliko</h2>
        {audit.error && <p className="text-destructive">{errMsg(audit.error)}</p>}
        <div className="max-h-80 divide-y overflow-auto">
          {audit.data?.map((a) => (
            <div key={a.id} className="py-3 text-sm">
              <b>{a.action}</b> · {dateTime(a.created_at)}
              <p className="break-all text-xs text-muted-foreground">
                {a.entity_id} · {JSON.stringify(a.details)}
              </p>
            </div>
          ))}
          {audit.data?.length === 0 && (
            <p className="text-muted-foreground">Hakuna mabadiliko bado.</p>
          )}
        </div>
      </section>
      <Dialog open={!!form} onOpenChange={(v) => !v && setForm(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Agent / Promo Code</DialogTitle>
          </DialogHeader>
          {form && (
            <form className="space-y-4" onSubmit={save}>
              <label className="block text-sm">
                User aliyesajiliwa
                <select
                  aria-label="User aliyesajiliwa"
                  className="mt-1 h-11 w-full rounded-md border bg-background px-2"
                  required
                  value={form.user}
                  onChange={(e) => setForm({ ...form, user: e.target.value })}
                >
                  <option value="">Chagua user</option>
                  {users.data?.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.phone} · {u.full_name}
                    </option>
                  ))}
                </select>
              </label>
              {users.error && <p className="text-destructive">{errMsg(users.error)}</p>}
              <label className="block text-sm">
                Promo Code
                <Input
                  required
                  pattern="[A-Z0-9_-]{3,20}"
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                />
              </label>
              <label className="block text-sm">
                Commission (%)
                <Input required type="number" readOnly value={form.rate} />
              </label>
              <label className="block text-sm">
                Status
                <select
                  className="mt-1 h-10 w-full rounded-md border bg-background px-2"
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                >
                  <option value="active">Active</option>
                  <option value="suspended">Suspended / Removed</option>
                </select>
              </label>
              <Button disabled={busy || !form.user} type="submit">
                {busy ? "Inahifadhi…" : "Hifadhi"}
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={!!action} onOpenChange={(v) => !v && setAction(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {action?.status === "paid" ? "Thibitisha malipo ya kamisheni" : "Kagua kamisheni"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={review} className="space-y-4">
            <p>
              {action?.deposit.reference} · {money(action?.deposit.commission)}
            </p>
            <label className="block text-sm">
              Ushahidi wa malipo au sababu
              <Input
                required
                minLength={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            <Button disabled={busy || note.trim().length < 3} type="submit">
              Thibitisha {action?.status}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
