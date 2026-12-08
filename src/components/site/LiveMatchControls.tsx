import { useState } from "react";
import { Radio, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { liveMatchPatch } from "@/lib/live-match";
import { type MatchRow } from "@/lib/matches";

type LivePatch = ReturnType<typeof liveMatchPatch>;
export function LiveMatchControls({
  match,
  busy,
  onSave,
}: {
  match: MatchRow;
  busy: boolean;
  onSave: (patch: LivePatch) => void;
}) {
  const [home, setHome] = useState(String(match.home_score ?? 0));
  const [away, setAway] = useState(String(match.away_score ?? 0));
  const [minute, setMinute] = useState(String(match.minute ?? 0));
  const [error, setError] = useState("");
  const locked = match.status === "finished" || match.status === "cancelled";
  const save = (goLive: boolean) => {
    try {
      const patch = liveMatchPatch({ home_score: home, away_score: away, minute }, goLive);
      setError("");
      onSave(patch);
    } catch {
      setError("Dakika na magoli ziwe namba kamili kuanzia 0.");
    }
  };
  return (
    <section
      aria-label={`Live ${match.home.name} dhidi ya ${match.away.name}`}
      className="space-y-2 border-t px-3 py-3"
    >
      <div className="grid grid-cols-3 gap-2">
        <label className="min-w-0 space-y-1 text-xs font-medium">
          <span className="block break-words">Magoli · {match.home.name}</span>
          <Input
            type="number"
            min="0"
            step="1"
            value={home}
            disabled={busy || locked}
            onChange={(e) => setHome(e.target.value)}
            aria-label={`Magoli ${match.home.name}`}
          />
        </label>
        <label className="min-w-0 space-y-1 text-xs font-medium">
          <span className="block break-words">Magoli · {match.away.name}</span>
          <Input
            type="number"
            min="0"
            step="1"
            value={away}
            disabled={busy || locked}
            onChange={(e) => setAway(e.target.value)}
            aria-label={`Magoli ${match.away.name}`}
          />
        </label>
        <label className="min-w-0 space-y-1 text-xs font-medium">
          <span className="block">Dakika</span>
          <Input
            type="number"
            min="0"
            step="1"
            value={minute}
            disabled={busy || locked}
            onChange={(e) => setMinute(e.target.value)}
            aria-label="Dakika"
          />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={busy || locked} onClick={() => save(true)}>
          <Radio className="size-4" />
          {busy
            ? "Inahifadhi…"
            : match.status === "live" && match.published
              ? "Sasisha Live"
              : "Weka Live hadharani"}
        </Button>
        <Button size="sm" variant="outline" disabled={busy || locked} onClick={() => save(false)}>
          <Save className="size-4" />
          Hifadhi magoli na dakika
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
