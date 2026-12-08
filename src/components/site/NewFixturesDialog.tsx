import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { emptyFixture, validateFixtureBatch, type FixtureDraft } from "@/lib/fixture-entry";
import { errMsg } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { topLeagueVideoFixtures, videoFixtureDraft } from "@/lib/video-fixtures";
import { screenshotFixtures } from "@/lib/screenshot-fixtures";

export function NewFixturesDialog() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [leagueId, setLeagueId] = useState("");
  const [rows, setRows] = useState<FixtureDraft[]>([emptyFixture()]);
  const [paste, setPaste] = useState("");
  const [error, setError] = useState("");
  const leagues = useQuery({
    queryKey: ["admin-leagues"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("leagues")
        .select("id,name,country,sport_id,sports(name,slug)")
        .order("name");
      if (error) throw error;
      return data ?? [];
    },
  });
  const league = leagues.data?.find((item) => item.id === leagueId);
  const twoWay = ["basketball", "tennis"].includes(league?.sports?.slug ?? "");
  const videoRows = topLeagueVideoFixtures.filter(
    (f) =>
      f.league.toLowerCase() === league?.name.toLowerCase() &&
      f.country.toLowerCase() === league?.country?.toLowerCase() &&
      Date.parse(`${f.kickoff}:00+03:00`) > Date.now(),
  );
  const screenshotRows = screenshotFixtures.filter(
    (f) =>
      f.league.toLowerCase() === league?.name.toLowerCase() &&
      f.country.toLowerCase() === league?.country?.toLowerCase() &&
      Date.parse(`${f.kickoff}:00+03:00`) > Date.now(),
  );
  const edit = (index: number, patch: Partial<FixtureDraft>) => {
    setError("");
    setRows((all) => all.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };
  const save = useMutation({
    mutationFn: async () => {
      if (!league) throw new Error("Chagua ligi.");
      const fixtures = validateFixtureBatch(rows, twoWay);
      const { data, error } = await supabase.rpc("admin_create_fixtures", {
        _league_id: leagueId,
        _fixtures: fixtures,
      });
      if (error) throw error;
      if (!data || typeof data !== "object" || Array.isArray(data) || !("published" in data)) {
        throw new Error(
          "Mechi zimehifadhiwa, lakini uchapishaji wa kiotomatiki bado haujawezeshwa. Usirudie kuhifadhi; kagua mechi zilizohifadhiwa.",
        );
      }
      return data;
    },
    onSuccess: (result) => {
      toast.success(
        `Mechi ${result["published"]} zimehifadhiwa na kuchapishwa; zilizokuwepo ${result["skipped"] ?? 0} hazijarudiwa.`,
      );
      setRows([emptyFixture()]);
      setPaste("");
      setError("");
      setOpen(false);
      for (const key of ["admin-matches", "matches", "admin-teams"])
        void qc.invalidateQueries({ queryKey: [key] });
    },
    onError: (e) => {
      setError(errMsg(e));
      for (const key of ["admin-matches", "matches"])
        void qc.invalidateQueries({ queryKey: [key] });
    },
  });
  const addNames = () => {
    const names = paste
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (!names.length) return;
    setRows((current) => {
      const existing = current.filter((row) => Object.values(row).some(Boolean));
      return [...existing, ...names.map((match) => ({ ...emptyFixture(), match }))];
    });
    setPaste("");
    setError("");
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!save.isPending) setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus /> Ongeza mechi
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Ongeza mechi pamoja</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            setError("");
            save.mutate();
          }}
        >
          <fieldset disabled={save.isPending} className="min-w-0 space-y-4">
            <div className="space-y-1">
              <Label htmlFor="fixture-league">Ligi</Label>
              <select
                id="fixture-league"
                className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                value={leagueId}
                onChange={(e) => {
                  setLeagueId(e.target.value);
                  setError("");
                }}
              >
                <option value="">{leagues.isLoading ? "Inapakia ligi…" : "Chagua ligi"}</option>
                {leagues.data?.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.country} — {item.name}
                  </option>
                ))}
              </select>
              {leagues.error && (
                <p role="alert" className="text-sm text-destructive">
                  {errMsg(leagues.error)}
                </p>
              )}
            </div>
            {videoRows.length > 0 && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setRows(videoRows.map(videoFixtureDraft));
                  setError("");
                }}
              >
                Mechi za video · {videoRows.length}
              </Button>
            )}
            {screenshotRows.length > 0 && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setRows(screenshotRows.map(videoFixtureDraft));
                  setError("");
                }}
              >
                Mechi za picha · {screenshotRows.length}
              </Button>
            )}
            <details className="border-b pb-3">
              <summary className="cursor-pointer text-sm font-semibold">
                Bandika orodha ya mechi
              </summary>
              <div className="mt-2 space-y-2">
                <Label htmlFor="fixture-paste">Majina ya mechi</Label>
                <Textarea
                  id="fixture-paste"
                  value={paste}
                  onChange={(e) => setPaste(e.target.value)}
                  placeholder={"Home vs Away\nHome vs Away"}
                />
                <Button type="button" variant="outline" onClick={addNames} disabled={!paste.trim()}>
                  <Plus /> Ingiza orodha
                </Button>
              </div>
            </details>
            {rows.map((row, index) => (
              <div key={index} className="space-y-3 border-b pb-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Mechi {index + 1}</h3>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Ondoa mechi ${index + 1}`}
                    title="Ondoa mechi"
                    disabled={rows.length === 1}
                    onClick={() => setRows((all) => all.filter((_, i) => i !== index))}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
                <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                  <div className="min-w-0 space-y-1">
                    <Label htmlFor={`match-${index}`}>Home vs Away</Label>
                    <Input
                      id={`match-${index}`}
                      value={row.match}
                      onChange={(e) => edit(index, { match: e.target.value })}
                      placeholder="Home vs Away"
                      autoComplete="off"
                    />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <Label htmlFor={`kickoff-${index}`}>Tarehe na saa (Tanzania)</Label>
                    <Input
                      className="min-w-0 max-w-full"
                      id={`kickoff-${index}`}
                      type="datetime-local"
                      value={row.kickoff}
                      onChange={(e) => edit(index, { kickoff: e.target.value })}
                    />
                  </div>
                </div>
                <div className={`grid gap-2 ${twoWay ? "grid-cols-2" : "grid-cols-3"}`}>
                  {(["p1", ...(!twoWay ? ["px" as const] : []), "p2"] as const).map((key) => (
                    <div key={key} className="min-w-0 space-y-1">
                      <Label htmlFor={`${key}-${index}`}>
                        Odds {key === "p1" ? "1" : key === "px" ? "X" : "2"}
                      </Label>
                      <Input
                        id={`${key}-${index}`}
                        inputMode="decimal"
                        value={row[key]}
                        onChange={(e) => edit(index, { [key]: e.target.value })}
                      />
                    </div>
                  ))}
                </div>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              disabled={rows.length >= 100}
              onClick={() => setRows((all) => [...all, emptyFixture()])}
            >
              <Plus /> Ongeza nyingine
            </Button>
          </fieldset>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button className="w-full" type="submit" disabled={save.isPending || leagues.isLoading}>
            {save.isPending ? "Inahifadhi…" : `Hifadhi mechi zote (${rows.length})`}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
