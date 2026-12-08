import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Gift } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageTitle } from "@/components/site/RequireAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useAuth } from "@/lib/auth";
import { errMsg } from "@/lib/format";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/promotions")({
  head: () => seo("Promotions", "Current WinPari bonuses and offers."),
  component: Promos,
});

const tsh = (n: number | string | null | undefined) => `TSh ${Number(n ?? 0).toLocaleString()}`;

function Promos() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const promos = useQuery({
    queryKey: ["promotions"],
    queryFn: async () =>
      (await supabase.from("promotions").select("*").eq("active", true).order("sort")).data ?? [],
  });
  const campaigns = useQuery({
    queryKey: ["campaigns"],
    queryFn: async () => {
      const now = new Date().toISOString();
      const { data } = await supabase
        .from("bonus_campaigns")
        .select("*")
        .eq("active", true)
        .neq("kind", "promo_code")
        .order("created_at");
      return (data ?? []).filter(
        (c) => (!c.starts_at || c.starts_at <= now) && (!c.ends_at || c.ends_at >= now),
      );
    },
  });
  const mine = useQuery({
    queryKey: ["my-bonuses", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("my_bonus_progress");
      if (error) throw error;
      return data;
    },
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["my-bonuses"] });
    qc.invalidateQueries({ queryKey: ["wallet"] });
  };
  const claim = useMutation({
    mutationFn: async (v: { id?: string; code?: string }) => {
      const { data, error } = await supabase.rpc("claim_bonus", {
        _campaign_id: v.id ?? null,
        _promo_code: v.code ?? null,
      } as never);
      if (error) throw error;
      return data as { amount: number };
    },
    onSuccess: (d) => {
      toast.success(`Bonus of ${tsh(d.amount)} added to your bonus balance`);
      refresh();
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const release = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.rpc("release_bonus", { _claim_id: id });
      if (error) throw error;
      return data as { status: string };
    },
    onSuccess: (d) => {
      toast.success(
        d.status === "completed" ? "Bonus moved to your cash balance" : "This bonus has expired",
      );
      refresh();
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const [code, setCode] = useState("");

  return (
    <div className="space-y-6">
      <PageTitle
        title="Promotions"
        sub="Bonus funds are kept separate from cash and can only be withdrawn after the wagering requirement is met."
      />

      {user && (mine.data?.length ?? 0) > 0 && (
        <section className="space-y-2">
          <h2 className="font-bold">My bonuses</h2>
          {mine.data?.map((b) => {
            const pct =
              Number(b.wagering_required) > 0
                ? Math.min(100, (Number(b.wagered) / Number(b.wagering_required)) * 100)
                : 100;
            return (
              <div key={b.claim_id} className="rounded-xl border bg-card p-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-bold">{b.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {tsh(b.amount)} · {b.status} · expires{" "}
                      {new Date(b.expires_at).toLocaleDateString()}
                    </p>
                  </div>
                  {b.status === "active" && (
                    <Button
                      size="sm"
                      variant="gold"
                      disabled={pct < 100 || release.isPending}
                      onClick={() => release.mutate(b.claim_id)}
                    >
                      Move to cash
                    </Button>
                  )}
                </div>
                {b.status === "active" && (
                  <div className="mt-2">
                    <div className="h-2 overflow-hidden rounded-full bg-muted">
                      <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Wagered {tsh(b.wagered)} of {tsh(b.wagering_required)}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}

      {(campaigns.data?.length ?? 0) > 0 && (
        <section className="grid gap-3 md:grid-cols-2">
          {campaigns.data?.map((c) => (
            <div key={c.id} className="rounded-md border bg-card p-4">
              <div className="flex items-center gap-2 text-primary">
                <Gift className="size-5" />
                <span className="text-xs font-bold uppercase">{c.kind.replace("_", " ")}</span>
              </div>
              <h2 className="mt-2 text-2xl font-bold">{c.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{c.description}</p>
              <p className="mt-2 text-sm font-semibold">
                {c.kind === "deposit" ? `${c.deposit_pct}% of your deposit` : tsh(c.fixed_amount)}
                {Number(c.max_bonus) > 0 && ` (max ${tsh(c.max_bonus)})`}
              </p>
              <TermsDialog
                title={c.title}
                terms={c.terms}
                extra={`Minimum deposit ${tsh(c.min_deposit)} · Wager ${c.wagering_multiplier}x the bonus · Valid ${c.expiry_days} days`}
                canClaim={!!user}
                pending={claim.isPending}
                onAccept={() => claim.mutate({ id: c.id })}
              />
            </div>
          ))}
        </section>
      )}

      {user && (
        <section className="flex flex-wrap items-end gap-2 rounded-xl border bg-card p-3">
          <div className="flex-1 space-y-1">
            <p className="text-sm font-semibold">Have a promo code?</p>
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Enter code"
            />
          </div>
          <Button
            disabled={code.trim().length < 3 || claim.isPending}
            onClick={() => claim.mutate({ code: code.trim() })}
          >
            Redeem
          </Button>
        </section>
      )}

      <section className="grid gap-3 md:grid-cols-2">
        {promos.data?.map((p) => (
          <div key={p.id} className="rounded-md border bg-card p-4">
            {p.badge && (
              <span className="rounded-full bg-gold px-2 py-0.5 text-xs font-bold text-gold-foreground">
                {p.badge}
              </span>
            )}
            <h2 className="mt-2 text-2xl font-bold">{p.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{p.description}</p>
          </div>
        ))}
      </section>
      {promos.data?.length === 0 && campaigns.data?.length === 0 && (
        <p className="text-muted-foreground">No promotions right now.</p>
      )}
    </div>
  );
}

function TermsDialog({
  title,
  terms,
  extra,
  canClaim,
  pending,
  onAccept,
}: {
  title: string;
  terms: string;
  extra: string;
  canClaim: boolean;
  pending: boolean;
  onAccept: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="mt-3" size="sm">
          {canClaim ? "View terms & claim" : "View terms"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <p className="whitespace-pre-line text-sm">{terms}</p>
        <p className="text-xs text-muted-foreground">{extra}</p>
        {canClaim ? (
          <Button
            variant="gold"
            disabled={pending}
            onClick={() => {
              onAccept();
              setOpen(false);
            }}
          >
            I accept the terms — claim
          </Button>
        ) : (
          <p className="text-sm font-semibold">Log in to claim this offer.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
