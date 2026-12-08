import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { uploadLicenceEvidence, previewLicenceEvidence } from "@/lib/licence.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { errMsg } from "@/lib/format";

export function LicenceEvidence() {
  const upload = useServerFn(uploadLicenceEvidence),
    preview = useServerFn(previewLicenceEvidence);
  const qc = useQueryClient();
  const [file, setFile] = useState<File | null>(null),
    [number, setNumber] = useState(""),
    [qr, setQr] = useState(""),
    [source, setSource] = useState(""),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(false),
    [url, setUrl] = useState("");
  const rows = useQuery({
    queryKey: ["licence-evidence"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("licence_evidence")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const save = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("licence_number", number);
      form.set("qr_number", qr);
      form.set("source_reference", source);
      await upload({ data: form });
      await qc.invalidateQueries({ queryKey: ["licence-evidence"] });
      toast.success("Nyaraka zimehifadhiwa kwa ukaguzi");
      setFile(null);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const review = async (id: string, status: "reviewed" | "rejected") => {
    setBusy(true);
    try {
      const { error } = await supabase.rpc("review_licence_evidence", {
        _id: id,
        _status: status,
        _note: note,
        _source: source,
      });
      if (error) throw error;
      await qc.invalidateQueries({ queryKey: ["licence-evidence"] });
      toast.success("Hali ya ukaguzi imehifadhiwa");
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="space-y-3 border-y py-5">
      <h2 className="text-2xl font-bold">Uthibitisho wa leseni</h2>
      <p className="text-sm text-muted-foreground">Nyaraka binafsi · JPG, PNG, WebP au PDF · 4MB</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label>Namba kwenye leseni</Label>
          <Input
            aria-label="Namba kwenye leseni"
            value={number}
            onChange={(e) => setNumber(e.target.value)}
          />
        </div>
        <div>
          <Label>Namba iliyosomwa kwenye QR</Label>
          <Input aria-label="Namba ya QR" value={qr} onChange={(e) => setQr(e.target.value)} />
        </div>
      </div>
      <Input
        aria-label="Nyaraka za Bodi"
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
      />
      <Label>Kumbukumbu rasmi ya Bodi / kiungo</Label>
      <Input
        aria-label="Kumbukumbu ya Bodi"
        value={source}
        onChange={(e) => setSource(e.target.value)}
        maxLength={1000}
      />
      <Label>Maelezo ya ukaguzi na tofauti za namba</Label>
      <Textarea
        aria-label="Maelezo ya ukaguzi"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={2000}
      />
      <Button disabled={busy || !file || number.length < 3} onClick={save}>
        Pakia uthibitisho
      </Button>
      {rows.error && <p className="text-destructive">{errMsg(rows.error)}</p>}
      {rows.data?.map((row) => (
        <div key={row.id} className="space-y-2 border-t pt-3">
          <p className="font-bold break-words">
            {row.licence_number} ·{" "}
            {row.status === "reviewed"
              ? "Imekaguliwa ndani"
              : row.status === "rejected"
                ? "Imekataliwa"
                : "Inahitaji ukaguzi"}
          </p>
          <p className="text-sm text-muted-foreground">QR: {row.qr_number || "Haijaingizwa"}</p>
          {row.qr_number && row.qr_number !== row.licence_number && (
            <p className="text-sm text-destructive">Namba zinatofautiana</p>
          )}
          <p className="break-words text-xs">
            {row.review_note} {row.source_reference}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                try {
                  setUrl((await preview({ data: { id: row.id } })).url);
                } catch (e) {
                  toast.error(errMsg(e));
                }
              }}
            >
              Fungua nyaraka
            </Button>
            <Button
              size="sm"
              disabled={busy || note.trim().length < 10 || source.trim().length < 10}
              onClick={() => review(row.id, "reviewed")}
            >
              Hifadhi ukaguzi
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={busy || note.trim().length < 10}
              onClick={() => review(row.id, "rejected")}
            >
              Kataa
            </Button>
          </div>
        </div>
      ))}
      {url && (
        <a
          className="block text-sm font-bold text-primary"
          href={url}
          target="_blank"
          rel="noreferrer"
        >
          Angalia nyaraka binafsi (dakika 2)
        </a>
      )}
      <p className="text-xs text-muted-foreground">
        Ukaguzi wa ndani hauweki alama ya kuthibitishwa na Bodi kwenye tovuti.
      </p>
    </section>
  );
}
