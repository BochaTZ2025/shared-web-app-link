import { Check, Clock3, Minus, X } from "lucide-react";
import type { BetRow } from "@/lib/bets";
import { kickoff, ticketTime } from "@/lib/format";
import { tsh } from "@/lib/settings-payout";

export function PendingTicketDetails({ bet }: { bet: BetRow }) {
  return (
    <article className="pending-ticket mx-auto max-w-3xl">
      <section className="winning-ticket px-4 py-5 sm:px-6">
        <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
          <span>Ticket ID: {bet.bet_code ?? bet.id.slice(0, 8)}</span>
          <time dateTime={bet.placed_at}>{ticketTime(bet.placed_at)}</time>
        </div>
        <div className="mt-3 flex items-center justify-between gap-3 text-xl">
          <h1 className="font-semibold">{bet.legs_count > 1 ? "Multiple" : "Single"}</h1>
          <span className="flex items-center gap-2">
            <Clock3 className="size-5" />
            Running
          </span>
        </div>
        <div className="mt-3 flex items-center justify-between gap-3 border-b pb-4 text-base">
          <span className="text-muted-foreground">Total WinPari Return</span>
          <strong className="text-2xl">--</strong>
        </div>
        <dl className="space-y-2 py-4 text-base">
          <Total label="Total Stake" value={tsh(bet.stake)} />
          <Total label="Total Odds" value={Number(bet.total_odds).toFixed(2)} />
          <Total label="Max Bonus" value={tsh(bet.win_bonus)} />
          <Total label="WH Tax" value={`−${tsh(bet.tax)}`} />
          <Total label="To Win" value={tsh(bet.final_payout)} />
        </dl>
        <div className="border-t pt-3 text-xs text-muted-foreground">
          TZS · {bet.legs_count} {bet.legs_count === 1 ? "Selection" : "Selections"}
        </div>
      </section>
      <ul className="payment-surface divide-y">
        {bet.bet_legs.map((leg) => {
          const match = leg.matches;
          const scored = match?.home_score != null && match.away_score != null;
          const ResultIcon =
            leg.result === "won"
              ? Check
              : leg.result === "lost"
                ? X
                : leg.result === "void"
                  ? Minus
                  : Clock3;
          return (
            <li
              key={leg.id}
              className="grid grid-cols-[24px_minmax(0,1fr)] items-center gap-4 px-4 py-5 sm:px-6"
            >
              <ResultIcon
                aria-label={leg.result}
                className={`size-6 ${leg.result === "won" ? "text-success" : leg.result === "lost" ? "text-destructive" : "text-foreground"}`}
              />
              <div className="min-w-0">
                {match && (
                  <p className="text-xs text-muted-foreground">{kickoff(match.kickoff_at)}</p>
                )}
                <h2 className="mt-2 text-base font-medium underline underline-offset-4">
                  {leg.match_label}
                </h2>
                {scored && (
                  <p className="mt-2 text-sm">
                    <span className="text-muted-foreground">
                      {match.status === "finished" ? "FT Score" : "Score"}{" "}
                    </span>
                    {match.home_score}:{match.away_score}
                  </p>
                )}
                <dl className="mt-3 grid grid-cols-[50px_minmax(0,1fr)] gap-x-2 gap-y-1 bg-muted p-3 text-sm">
                  <dt className="text-muted-foreground">Pick:</dt>
                  <dd>
                    {leg.selection_label} @{Number(leg.price).toFixed(2)}
                  </dd>
                  <dt className="text-muted-foreground">Market:</dt>
                  <dd>{leg.market_name}</dd>
                  {leg.result !== "pending" && (
                    <>
                      <dt className="text-muted-foreground">Result:</dt>
                      <dd className="capitalize">{leg.result}</dd>
                    </>
                  )}
                </dl>
              </div>
            </li>
          );
        })}
      </ul>
    </article>
  );
}

function Total({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right tabular-nums">{value}</dd>
    </div>
  );
}
