import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Save } from "lucide-react";
import { useSettings } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { footerText, withFooterText, type FooterText } from "@/lib/footer-settings";
import { errMsg } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function FooterTextSettings() {
  const settings = useSettings();
  const qc = useQueryClient();
  const [form, setForm] = useState(() => footerText(undefined));
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (settings.data) setForm(footerText(settings.data.homepage, settings.data.brand_name));
  }, [settings.data]);
  const field = (key: keyof FooterText, label: string, multiline = false) => (
    <div className="space-y-1">
      <Label htmlFor={`footer-${key}`}>{label}</Label>
      {multiline ? (
        <Textarea
          id={`footer-${key}`}
          rows={3}
          maxLength={1000}
          value={form[key]}
          onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        />
      ) : (
        <Input
          id={`footer-${key}`}
          maxLength={80}
          value={form[key]}
          onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        />
      )}
    </div>
  );
  async function save() {
    if (saving || !settings.data) return;
    if (Object.values(form).some((value) => !value.trim())) {
      toast.error("Jaza sehemu zote za maneno.");
      return;
    }
    setSaving(true);
    try {
      // Read the latest JSON so independently saved homepage settings are retained.
      const current = await supabase.from("site_settings").select("homepage").eq("id", 1).single();
      if (current.error) throw current.error;
      const text = Object.fromEntries(
        Object.entries(form).map(([key, value]) => [key, value.trim()]),
      ) as FooterText;
      const result = await supabase
        .from("site_settings")
        .update({
          homepage: withFooterText(current.data.homepage, text),
          updated_at: new Date().toISOString(),
        })
        .eq("id", 1)
        .select("id")
        .single();
      if (result.error) throw result.error;
      await qc.invalidateQueries({ queryKey: ["settings"] });
      toast.success("Maneno ya chini yamehifadhiwa.");
    } catch (error) {
      toast.error(errMsg(error));
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="space-y-4 border-y py-5" aria-labelledby="footer-text-heading">
      <h2 id="footer-text-heading" className="text-lg font-bold">
        Maneno ya chini ya ukurasa
      </h2>
      {field("title", "Jina linaloonekana chini")}
      <div className="grid gap-4 sm:grid-cols-2">
        {field("message_sw", "Ujumbe wa Kiswahili", true)}
        {field("message_en", "Ujumbe wa Kiingereza", true)}
        {field("back_sw", "Kitufe cha kurudi juu — Kiswahili")}
        {field("back_en", "Kitufe cha kurudi juu — Kiingereza")}
      </div>
      <Button
        disabled={saving || settings.isPending || settings.isError}
        onClick={() => void save()}
      >
        <Save className="size-4" />
        {saving ? "Inahifadhi…" : "Hifadhi maneno ya chini"}
      </Button>
    </section>
  );
}
