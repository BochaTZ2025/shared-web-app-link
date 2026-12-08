import { seo } from "@/lib/seo";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, useSettings } from "@/lib/auth";
import { PageTitle } from "@/components/site/RequireAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { errMsg } from "@/lib/format";
import { gatewayEnabled } from "@/lib/payment-routing";
import { LicenceEvidence } from "@/components/site/LicenceEvidence";
import { CountryLimits } from "@/components/site/CountryLimits";
import { FooterTextSettings } from "@/components/site/FooterTextSettings";
import { withHomepageSettings } from "@/lib/footer-settings";

export const Route = createFileRoute("/admin/settings")({
  head: () => ({
    meta: [
      ...seo("Website settings", "Manage WinPari limits, tax and win bonus rules.").meta,
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { isAdmin } = useAuth();
  const s = useSettings();
  const qc = useQueryClient();
  const [f, setF] = useState<any>({});
  useEffect(() => {
    if (s.data)
      setF({
        brand_name: s.data.brand_name,
        announcement: s.data.announcement ?? "",
        min_stake: String(s.data.min_stake),
        max_stake: String(s.data.max_stake),
        max_payout: String(s.data.max_payout),
        support_phone: s.data.support_phone ?? "",
        support_email: s.data.support_email ?? "",
        support_whatsapp: s.data.support_whatsapp ?? "",
        min_deposit: String((s.data.payment_settings as any)?.min_deposit ?? 65000),
        max_deposit: String((s.data.payment_settings as any)?.max_deposit ?? 5000000),
        min_withdrawal: String((s.data.payment_settings as any)?.min_withdrawal ?? 2000),
        maintenance_mode: s.data.maintenance_mode,
        demo_mode: s.data.demo_mode,
        sonicpesa_enabled: gatewayEnabled(s.data.payment_settings, "SONICPESA"),
        abliner_enabled: gatewayEnabled(s.data.payment_settings, "ABLINER"),
        taifapay_enabled: gatewayEnabled(s.data.payment_settings, "TAIFAPAY"),
      });
  }, [s.data]);

  if (!isAdmin)
    return <p className="text-muted-foreground">Only administrators can change settings.</p>;

  const save = async () => {
    const min = Number(f.min_stake),
      max = Number(f.max_stake);
    if (!(min > 0) || !(max >= min)) {
      toast.error("Stake limits are invalid");
      return;
    }
    const minD = Number(f.min_deposit),
      maxD = Number(f.max_deposit),
      minW = Number(f.min_withdrawal);
    if (!(minD > 0) || !(maxD >= minD) || !(minW > 0)) {
      toast.error("Deposit/withdrawal limits are invalid");
      return;
    }
    const { error } = await supabase
      .from("site_settings")
      .update({
        brand_name: String(f.brand_name).slice(0, 40),
        announcement: String(f.announcement).slice(0, 300),
        min_stake: min,
        max_stake: max,
        max_payout: Number(f.max_payout),
        payment_settings: {
          ...((s.data?.payment_settings as object) ?? {}),
          min_deposit: minD,
          max_deposit: maxD,
          min_withdrawal: minW,
          sonicpesa_enabled: !!f.sonicpesa_enabled,
          abliner_enabled: !!f.abliner_enabled,
          taifapay_enabled: !!f.taifapay_enabled,
        },
        support_phone: String(f.support_phone),
        support_email: String(f.support_email),
        support_whatsapp: String(f.support_whatsapp),
        maintenance_mode: !!f.maintenance_mode,
        demo_mode: !!f.demo_mode,
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1);
    if (error) {
      toast.error(errMsg(error));
      return;
    }
    toast.success("Settings saved");
    qc.invalidateQueries({ queryKey: ["settings"] });
  };
  const txt = (k: string, label: string) => (
    <div className="space-y-1">
      <Label>{label}</Label>
      <Input value={String(f[k] ?? "")} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </div>
  );

  return (
    <div className="space-y-5">
      <CountryLimits />
      <PageTitle title="Website settings" />
      <FooterTextSettings />
      <LicenceEvidence />
      <HomepageSettings />
      <div className="space-y-3 rounded-xl border bg-card p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          {txt("brand_name", "Brand name")}
          {txt("support_phone", "Support phone")}
          {txt("support_email", "Support email")}
          {txt("support_whatsapp", "Support WhatsApp")}
          {txt("min_stake", "Minimum stake (TZS)")}
          {txt("max_stake", "Maximum stake (TZS)")}
          {txt("max_payout", "Maximum payout (TZS)")}
          {txt("min_deposit", "Minimum deposit (TZS)")}
          {txt("max_deposit", "Maximum deposit (TZS)")}
          {txt("min_withdrawal", "Minimum withdrawal (TZS)")}
        </div>
        <div className="space-y-1">
          <Label>Homepage announcement</Label>
          <Textarea
            value={String(f.announcement ?? "")}
            onChange={(e) => setF({ ...f, announcement: e.target.value })}
          />
        </div>
        <section className="space-y-3 border-y py-4" aria-label="Kampuni za malipo">
          <h2 className="text-lg font-bold">Kampuni za malipo</h2>
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="taifapay-enabled">TaifaPay · Deposit za Tanzania (TZS)</Label>
            <Switch
              id="taifapay-enabled"
              checked={!!f.taifapay_enabled}
              onCheckedChange={(value) => setF({ ...f, taifapay_enabled: value })}
            />
          </div>
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="sonicpesa-enabled">SonicPesa · Tanzania Vodacom (TZS)</Label>
            <Switch
              id="sonicpesa-enabled"
              checked={!!f.sonicpesa_enabled}
              onCheckedChange={(value) => setF({ ...f, sonicpesa_enabled: value })}
            />
          </div>
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="abliner-enabled">
              Abliner · Tanzania Airtel/Yas/Halotel (TZS) + Uganda (UGX)
            </Label>
            <Switch
              id="abliner-enabled"
              checked={!!f.abliner_enabled}
              onCheckedChange={(value) => setF({ ...f, abliner_enabled: value })}
            />
          </div>
        </section>
        <div className="flex flex-wrap gap-6">
          <label className="flex items-center gap-2">
            <Switch
              checked={!!f.maintenance_mode}
              onCheckedChange={(v) => setF({ ...f, maintenance_mode: v })}
            />{" "}
            Maintenance mode
          </label>
          <label className="flex items-center gap-2">
            <Switch checked={!!f.demo_mode} onCheckedChange={(v) => setF({ ...f, demo_mode: v })} />{" "}
            Payment processing mode
          </label>
        </div>
        <p className="text-xs text-muted-foreground">
          Payment gateway secrets are stored securely on the server, never on this page.
        </p>
        <Button onClick={save}>Save settings</Button>
      </div>
      <PayoutRules />
      <Promotions />
    </div>
  );
}

function Promotions() {
  const qc = useQueryClient();
  const [n, setN] = useState({ title: "", description: "", badge: "", link_url: "", icon: "gift" });
  const q = useQuery({
    queryKey: ["admin-promos"],
    queryFn: async () => (await supabase.from("promotions").select("*").order("sort")).data ?? [],
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["admin-promos"] });
    qc.invalidateQueries({ queryKey: ["promotions"] });
  };
  const run = async (p: PromiseLike<{ error: unknown }>, msg: string) => {
    const { error } = await p;
    if (error) toast.error(errMsg(error));
    else {
      toast.success(msg);
      refresh();
    }
  };
  return (
    <div className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="text-xl font-bold uppercase">Promotions & banners</h2>
      {q.data?.map((p) => (
        <div key={p.id} className="flex items-center gap-2 border-b pb-2 text-sm">
          <div className="flex-1">
            <b>{p.title}</b>{" "}
            {p.badge && <span className="text-xs text-muted-foreground">[{p.badge}]</span>}
            <p className="text-xs text-muted-foreground">{p.description}</p>
          </div>
          <Switch
            checked={p.active}
            onCheckedChange={(v) =>
              run(supabase.from("promotions").update({ active: v }).eq("id", p.id), "Updated")
            }
          />
          <Button
            size="icon"
            variant="ghost"
            onClick={() =>
              confirm("Delete promotion?") &&
              run(supabase.from("promotions").delete().eq("id", p.id), "Deleted")
            }
          >
            <Trash2 />
          </Button>
        </div>
      ))}
      <div className="grid gap-2 sm:grid-cols-3">
        <Input
          placeholder="Title"
          value={n.title}
          onChange={(e) => setN({ ...n, title: e.target.value })}
        />
        <Input
          placeholder="Description"
          value={n.description}
          onChange={(e) => setN({ ...n, description: e.target.value })}
        />
        <Input
          placeholder="Badge"
          value={n.badge}
          onChange={(e) => setN({ ...n, badge: e.target.value })}
        />
        <Input
          placeholder="Read more link (/promotions or https://)"
          value={n.link_url}
          onChange={(e) => setN({ ...n, link_url: e.target.value })}
        />
        <select
          className="rounded-md border bg-background px-2 text-sm"
          value={n.icon}
          onChange={(e) => setN({ ...n, icon: e.target.value })}
        >
          <option value="gift">Gift</option>
          <option value="casino">Casino</option>
          <option value="app">App</option>
        </select>
        <Button
          disabled={n.title.length < 3}
          onClick={() => {
            run(
              supabase.from("promotions").insert({
                title: n.title.slice(0, 80),
                description: n.description.slice(0, 300),
                badge: n.badge.slice(0, 12) || null,
                link_url: /^(\/|https:\/\/)/.test(n.link_url) ? n.link_url : null,
                icon: n.icon,
                sort: (q.data?.length ?? 0) + 1,
              }),
              "Promotion added",
            );
            setN({ title: "", description: "", badge: "", link_url: "", icon: "gift" });
          }}
        >
          Add
        </Button>
      </div>
    </div>
  );
}

function PayoutRules() {
  const s = useSettings();
  const qc = useQueryClient();
  const [rate, setRate] = useState("15");
  const [incl, setIncl] = useState(true);
  const [minOdds, setMinOdds] = useState("1.20");
  const [rules, setRules] = useState<{ legs: string; pct: string }[]>([]);
  useEffect(() => {
    if (!s.data) return;
    setRate(String(s.data.tax_rate));
    setIncl(s.data.tax_include_bonus);
    setMinOdds(String(s.data.bonus_min_odds));
    setRules(
      ((s.data.bonus_rules as { legs: number; pct: number }[]) ?? []).map((r) => ({
        legs: String(r.legs),
        pct: String(r.pct),
      })),
    );
  }, [s.data]);
  const save = async () => {
    const r = Number(rate),
      mo = Number(minOdds);
    const parsed = rules.map((x) => ({ legs: Math.floor(Number(x.legs)), pct: Number(x.pct) }));
    if (!(r >= 0 && r <= 100)) return void toast.error("Tax rate lazima iwe 0–100%");
    if (!(mo >= 1)) return void toast.error("Minimum odds lazima iwe 1.00 au zaidi");
    if (parsed.some((x) => !(x.legs >= 1 && x.legs <= 20) || !(x.pct >= 0 && x.pct <= 1000)))
      return void toast.error("Bonus rules si sahihi");
    const { error } = await supabase
      .from("site_settings")
      .update({
        tax_rate: r,
        tax_include_bonus: incl,
        bonus_min_odds: mo,
        bonus_rules: parsed.sort((a, b) => a.legs - b.legs),
      })
      .eq("id", 1);
    if (error) return void toast.error(errMsg(error));
    toast.success("Kodi na bonus zimehifadhiwa");
    qc.invalidateQueries({ queryKey: ["settings"] });
  };
  return (
    <div className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="text-xl font-bold uppercase">Tax & win bonus</h2>
      <p className="text-xs text-muted-foreground">
        Payout = Stake × Odds + Bonus − Kodi. Bonus = % ya faida (winnings − stake). Kodi = rate ×
        faida{incl ? " + bonus" : ""}. Bets zilizowekwa zinatumia sheria zilizokuwepo wakati wa
        kuweka.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label>Withholding tax (%)</Label>
          <Input inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label>Bonus minimum odds per leg</Label>
          <Input inputMode="decimal" value={minOdds} onChange={(e) => setMinOdds(e.target.value)} />
        </div>
        <label className="flex items-end gap-2 pb-2 text-sm">
          <Switch checked={incl} onCheckedChange={setIncl} /> Tax includes bonus
        </label>
      </div>
      <div className="space-y-2">
        <Label>Bonus rules (mechi ≥ legs → %)</Label>
        {rules.map((r, i) => (
          <div key={i} className="flex items-center gap-2">
            <Input
              className="w-24"
              inputMode="numeric"
              value={r.legs}
              onChange={(e) =>
                setRules(rules.map((x, j) => (j === i ? { ...x, legs: e.target.value } : x)))
              }
            />
            <span className="text-sm">legs →</span>
            <Input
              className="w-24"
              inputMode="decimal"
              value={r.pct}
              onChange={(e) =>
                setRules(rules.map((x, j) => (j === i ? { ...x, pct: e.target.value } : x)))
              }
            />
            <span className="text-sm">%</span>
            <Button
              size="icon"
              variant="ghost"
              onClick={() => setRules(rules.filter((_, j) => j !== i))}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
        <Button
          variant="outline"
          size="sm"
          onClick={() => setRules([...rules, { legs: "", pct: "" }])}
        >
          Add rule
        </Button>
      </div>
      <Button onClick={save}>Save tax & bonus</Button>
    </div>
  );
}

function HomepageSettings() {
  const s = useSettings();
  const qc = useQueryClient();
  const hp = ((s.data as any)?.homepage ?? {}) as {
    featured_leagues?: string[];
    strip_text?: string;
    strip_url?: string;
  };
  const [leagues, setLeagues] = useState("");
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  useEffect(() => {
    setLeagues((hp.featured_leagues ?? []).join("\n"));
    setText(hp.strip_text ?? "");
    setUrl(hp.strip_url ?? "");
  }, [s.data]);
  const save = async () => {
    const current = await supabase.from("site_settings").select("homepage").eq("id", 1).single();
    if (current.error) {
      toast.error(errMsg(current.error));
      return;
    }
    const homepage = withHomepageSettings(current.data.homepage, {
      featured_leagues: leagues
        .split("\n")
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, 20),
      strip_text: text.slice(0, 120),
      strip_url: url.startsWith("/") || url.startsWith("https://") ? url : "",
    });
    const { error } = await supabase
      .from("site_settings")
      .update({ homepage } as any)
      .eq("id", 1);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Homepage updated");
    qc.invalidateQueries({ queryKey: ["settings"] });
  };
  return (
    <div className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="text-lg font-bold">Homepage</h2>
      <div className="space-y-1">
        <Label>
          Featured leagues (one per line, in display order — must match league names exactly)
        </Label>
        <Textarea rows={8} value={leagues} onChange={(e) => setLeagues(e.target.value)} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label>Bottom promo strip text (empty = hidden)</Label>
          <Input value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label>Strip link (/promotions or https://…)</Label>
          <Input value={url} onChange={(e) => setUrl(e.target.value)} />
        </div>
      </div>
      <Button onClick={save}>Save homepage</Button>
    </div>
  );
}
