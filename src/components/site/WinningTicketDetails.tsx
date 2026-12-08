import type { ReactNode } from "react";
import { Check, Trophy, Minus } from "lucide-react";
import type { BetRow } from "@/lib/bets";
import { kickoff, ticketTime } from "@/lib/format";
import { tsh } from "@/lib/settings-payout";

export function WinningTicketDetails({ bet, actions }: { bet: BetRow; actions: ReactNode }) {
  return (
    <article className="winning-ticket mx-auto max-w-3xl">
      <section className="px-4 py-5 sm:px-6">
        <div className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
          <span>Ticket ID: {bet.bet_code ?? bet.id.slice(0, 8)}</span>
          <time dateTime={bet.placed_at}>{ticketTime(bet.placed_at)}</time>
        </div>
        <div className="mt-4 flex items-center justify-between gap-3 text-xl font-bold">
          <h1>{bet.legs_count > 1 ? "Multiple" : "Single"}</h1>
          <span className="flex items-center gap-2 text-success">
            <Trophy className="size-6" />
            Won
          </span>
        </div>
        <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2 border-b pb-4">
          <span className="text-muted-foreground">Total WinPari Return</span>
          <strong className="text-2xl text-success">
            <span className="mr-1 text-xs font-medium">TZS</span>
            {tsh(bet.payout)}
          </strong>
        </div>
        <dl className="space-y-2 border-b py-4 text-base">
          <Total label="Total Stake" value={tsh(bet.stake)} />
          <Total label="Total Odds" value={Number(bet.total_odds).toFixed(2)} />
          <Total label="Total Bonus" value={tsh(bet.win_bonus)} />
          <Total label="WH Tax" value={`−${tsh(bet.tax)}`} />
        </dl>
        <div className="pt-4" data-receipt-exclude="true">
          {actions}
        </div>
        <p className="-mx-4 mt-4 break-all border-t px-4 py-4 text-center text-lg italic sm:-mx-6 sm:px-6">
          <span className="text-muted-foreground">Verify Code </span>
          <code className="font-semibold tracking-wide text-success">
            TZ{bet.bet_code ?? bet.id.slice(0, 8)}
          </code>
        </p>
      </section>
      <div className="border-y bg-muted px-4 py-3 text-center text-xs text-muted-foreground">
        WinPari · {bet.legs_count} {bet.legs_count === 1 ? "Selection" : "Selections"}
      </div>
      <ul className="divide-y">
        {bet.bet_legs.map((leg) => {
          const match = leg.matches;
          const scored = match?.home_score != null && match.away_score != null;
          return (
            <li
              key={leg.id}
              className="grid grid-cols-[28px_minmax(0,1fr)] gap-3 px-4 py-5 sm:px-6"
            >
              <div className="flex items-center justify-center">
                <span
                  className={`grid size-6 place-items-center rounded-full ${leg.result === "won" ? "bg-success text-primary-foreground" : "bg-muted text-muted-foreground"}`}
                  aria-label={leg.result}
                >
                  {leg.result === "won" ? (
                    <Check className="size-4" />
                  ) : (
                    <Minus className="size-4" />
                  )}
                </span>
              </div>
              <div className="min-w-0">
                {match && (
                  <p className="text-xs text-muted-foreground">{kickoff(match.kickoff_at)}</p>
                )}
                <h2 className="mt-2 text-base font-semibold underline underline-offset-4">
                  {leg.match_label}
                </h2>
                <p className="mt-2 text-sm">
                  <span className="text-muted-foreground">FT Score </span>
                  {scored ? `${match.home_score}:${match.away_score}` : "—"}
                </p>
                <div className="relative mt-3 overflow-hidden bg-muted p-3 pr-12">
                  <dl className="grid grid-cols-[52px_minmax(0,1fr)] gap-x-2 gap-y-1 text-sm">
                    <dt className="text-muted-foreground">Pick</dt>
                    <dd className="flex flex-wrap items-center gap-1 font-semibold">
                      {leg.selection_label} @{Number(leg.price).toFixed(2)}
                      {leg.result === "won" && <Check className="size-4 text-success" />}
                    </dd>
                    <dt className="text-muted-foreground">Market</dt>
                    <dd>{leg.market_name}</dd>
                    <dt className="text-muted-foreground">Result</dt>
                    <dd className="capitalize">{leg.result}</dd>
                  </dl>
                  {leg.result === "won" && (
                    <Trophy
                      aria-hidden
                      className="absolute right-2 top-1/2 size-9 -translate-y-1/2 text-success/20"
                    />
                  )}
                </div>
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
      <dd className="text-right font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
