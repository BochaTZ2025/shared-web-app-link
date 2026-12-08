import { useEffect, useState } from "react";
import { Bot, Check, Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { aviatorDemoFrame } from "@/lib/aviator-demo";

export function AviatorDemoActivity() {
  const [tick, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setTick((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, [running]);
  const frame = aviatorDemoFrame(tick);
  const number = (value: number) => value.toLocaleString("en-TZ");

  return (
    <section
      className="mt-3 border-t border-aviator-grid bg-aviator-panel"
      aria-label="Roboti za maonyesho"
    >
      <div className="flex items-center justify-between gap-2 px-4 py-3">
        <h2 className="flex items-center gap-2 text-sm font-bold">
          <Bot className="size-4 text-aviator-cyan" />
          Roboti <span className="text-xs text-aviator-cyan">DEMO</span>
        </h2>
        <Button
          size="icon"
          variant="ghost"
          aria-label={running ? "Sitisha demo" : "Endelea demo"}
          title={running ? "Sitisha demo" : "Endelea demo"}
          onClick={() => setRunning((value) => !value)}
          className="text-aviator-muted hover:bg-aviator-control"
        >
          {running ? <Pause /> : <Play />}
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-y border-aviator-grid px-4 py-2 text-xs">
        <span className="text-aviator-muted">Roboti 6 · Pesa za maonyesho, si malipo halisi</span>
        <span
          className={`font-bold tabular-nums ${frame.ended ? "text-aviator-red" : "text-aviator-cyan"}`}
        >
          DEMO {frame.multiplier.toFixed(2)}x
        </span>
      </div>
      <div className="grid grid-cols-[1fr_1fr_.8fr_1fr] gap-2 px-4 py-2 text-[11px] text-aviator-muted">
        <span>Roboti</span>
        <span className="text-right">Dau (DEMO)</span>
        <span className="text-right">Cash out</span>
        <span className="text-right">Payout (DEMO)</span>
      </div>
      <div className="divide-y divide-aviator-grid">
        {frame.rows.map((row) => (
          <div
            key={row.id}
            className={`grid h-11 grid-cols-[1fr_1fr_.8fr_1fr] items-center gap-2 px-4 text-xs tabular-nums transition-colors ${row.status === "cashed" ? "bg-aviator-green/10" : ""}`}
          >
            <span className="flex items-center gap-1 text-aviator-muted">
              <Bot className="size-3 shrink-0" />
              {row.id}
            </span>
            <span className="text-right">{number(row.stake)}</span>
            <span
              className={`text-right font-bold ${row.status === "cashed" ? "text-aviator-green" : row.status === "crashed" ? "text-aviator-red" : "text-aviator-muted"}`}
            >
              {row.status === "cashed"
                ? `${row.target.toFixed(2)}x`
                : row.status === "crashed"
                  ? "Imeruka"
                  : "Inapaa"}
            </span>
            <span className="flex items-center justify-end gap-1 font-bold text-aviator-green">
              {row.status === "cashed" ? (
                <>
                  <Check className="size-3 shrink-0" />
                  {number(row.payout)}
                </>
              ) : (
                "—"
              )}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
