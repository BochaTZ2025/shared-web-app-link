import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSettings } from "@/lib/auth";
import { COUNTRIES } from "@/lib/countries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { errMsg } from "@/lib/format";
import { validateCountryLimits, type CountryLimit, LIMIT_FIELDS } from "@/lib/country-limits";

const CODES = ["UG"] as const;

/** Admin editor for Uganda stake, deposit and withdrawal limits (Abliner). */
export function CountryLimits() {
  const s = useSettings();
  const qc = useQueryClient();
  const [f, setF] = useState<Record<string, CountryLimit>>({});
  useEffect(() => {
    const cl =
      (s.data as { country_limits?: Record<string, CountryLimit> } | undefined)?.country_limits ??
      {};
    setF(
      Object.fromEntries(
        CODES.map((c) => [
          c,
          {
            enabled: true,
            min_stake: 0,
            max_stake: 0,
            min_deposit: 0,
            max_deposit: 0,
            min_withdrawal: 0,
            max_withdrawal: 0,
            ...(cl[c] ?? {}),
          },
        ]),
      ),
    );
  }, [s.data]);

  const save = async () => {
    const err = validateCountryLimits(f);
    if (err) {
      toast.error(err);
      return;
    }
    const current =
      (s.data as { country_limits?: Record<string, CountryLimit> } | undefined)?.country_limits ??
      {};
    const disabled = (code: "KE" | "RW") => ({ ...current[code], enabled: false });
    const { error } = await supabase
      .from("site_settings")
      .update({
        country_limits: {
          ...current,
          UG: f["UG"],
          KE: disabled("KE"),
          RW: disabled("RW"),
        } as never,
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1);
    if (error) {
      toast.error(errMsg(error));
      return;
    }
    toast.success("Mipaka ya nchi imehifadhiwa");
    qc.invalidateQueries({ queryKey: ["settings"] });
    qc.invalidateQueries({ queryKey: ["my-limits"] });
  };

  return (
    <section className="space-y-4 rounded-xl border bg-card p-4">
      <div>
        <h2 className="text-xl font-bold uppercase">Uganda (Abliner · UGX)</h2>
        <p className="text-xs text-muted-foreground">
          Mipaka ya dau, kuweka na kutoa pesa Uganda. Kenya na Rwanda haziruhusiwi kwa malipo mapya.
        </p>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        {CODES.map((c) => {
          const row = f[c];
          if (!row) return null;
          const set = (k: keyof CountryLimit, v: number | boolean) =>
            setF({ ...f, [c]: { ...row, [k]: v } });
          return (
            <div key={c} className="space-y-2 rounded-lg border p-3">
              <div className="flex items-center justify-between">
                <p className="font-bold">
                  {COUNTRIES[c].flag} {COUNTRIES[c].name} · {COUNTRIES[c].currency}
                </p>
                <label className="flex items-center gap-2 text-xs">
                  Washa <Switch checked={row.enabled} onCheckedChange={(v) => set("enabled", v)} />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {LIMIT_FIELDS.map(([k, label]) => (
                  <div key={k} className="space-y-1">
                    <Label className="text-xs">{label}</Label>
                    <Input
                      inputMode="numeric"
                      value={String(row[k])}
                      onChange={(e) => set(k, Number(e.target.value.replace(/\D/g, "")))}
                    />
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <Button onClick={save}>Hifadhi mipaka ya nchi</Button>
    </section>
  );
}
