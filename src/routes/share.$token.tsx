import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { z } from "zod";
import { Check, Copy, Share2, Trophy } from "lucide-react";
import { toast } from "sonner";
import { getWinningReceipt } from "@/lib/winning-share.functions";
import { seo } from "@/lib/seo";
import { tsh } from "@/lib/settings-payout";
import { shareText, winningShareUrl } from "@/lib/share";
import { Button } from "@/components/ui/button";
import { ticketTime } from "@/lib/format";

const receiptQuery = (token: string) =>
  queryOptions({
    queryKey: ["shared-win", token],
    queryFn: () =>
      z.string().uuid().safeParse(token).success
        ? getWinningReceipt({ data: { token } })
        : Promise.resolve(null),
  });

export const Route = createFileRoute("/share/$token")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(receiptQuery(params.token)),
  head: ({ loaderData }) => ({
    meta: [
      ...seo(
        "Mkeka ulioshinda",
        loaderData
          ? `Ushindi wa TSH ${tsh(loaderData.payout)} kwenye WinPari.`
          : "Mkeka ulioshinda kwenye WinPari.",
      ).meta,
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SharedWin,
});

function Confetti() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {Array.from({ length: 26 }).map((_, i) => (
        <span
          key={i}
          className="confetti"
          style={{
            left: `${(i * 3.9) % 100}%`,
            animationDelay: `${(i % 9) * 0.4}s`,
            animationDuration: `${2.6 + (i % 5) * 0.5}s`,
            background:
              i % 3 === 0
                ? "var(--gold)"
                : i % 3 === 1
                  ? "var(--primary)"
                  : "var(--nav-foreground)",
          }}
        />
      ))}
    </div>
  );
}

function SharedWin() {
  const { token } = Route.useParams();
  const { data: b } = useSuspenseQuery(receiptQuery(token));
  if (!b) {
    return (
      <div className="py-12 text-center">
        <h1 className="text-xl font-bold">Mkeka haupatikani</h1>
        <Button asChild variant="outline" className="mt-4">
          <Link to="/">WinPari</Link>
        </Button>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-lg space-y-4 pb-8">
      {/* Celebration hero */}
      <header className="relative overflow-hidden bg-background px-4 pb-8 pt-10 text-center text-foreground">
        <Confetti />
        <div className="relative">
          <span className="trophy inline-block text-7xl drop-shadow-lg" aria-hidden>
            🏆
          </span>
          <h1 className="mt-3 text-3xl font-extrabold">UMESHINDA!</h1>
          <p className="mt-1 text-sm opacity-80">Hongera! Mkeka huu umeshinda kwenye WinPari</p>
          <p className="mt-4 text-4xl font-extrabold text-primary">TSH {tsh(b.payout)}</p>
          <p className="mt-1 text-xs uppercase tracking-widest opacity-70">
            WinPari · Mkeka ulioshinda
          </p>
        </div>
      </header>

      {/* Ticket code — copy & paste */}
      <div className="flex items-center justify-between gap-3 rounded-2xl border bg-card px-4 py-3 shadow-sm">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">Namba ya mkeka</p>
          <p className="truncate text-lg font-extrabold tracking-wider">#{b.bet_code}</p>
          {b.placed_at && (
            <p className="mt-1 text-xs text-muted-foreground">
              Iliwekwa: <time dateTime={b.placed_at}>{ticketTime(b.placed_at)}</time>
            </p>
          )}
        </div>
        <CopyCode code={b.bet_code ?? ""} />
      </div>

      {/* Bet summary */}
      <div className="rounded-2xl border bg-card p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <p className="font-bold">
            {b.legs_count > 1 ? "Multibet" : "Single"} · Mechi {b.legs_count}
          </p>
          <span className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground">
            <Check className="size-3.5" /> IMESHINDA
          </span>
        </div>
        <dl className="space-y-2 text-sm">
          <Row label="Odds Jumla" value={b.total_odds.toFixed(2)} />
          <Row label="Dau" value={`TSH ${tsh(b.stake)}`} />
          <Row label={`Bonasi ya Ushindi (${b.bonus_pct}%)`} value={`TSH ${tsh(b.win_bonus)}`} />
          <Row label={`Kodi (${b.tax_rate}%)`} value={`- TSH ${tsh(b.tax)}`} />
          <div className="mt-2 flex justify-between rounded-xl bg-gold/20 px-3 py-2.5 text-base font-extrabold">
            <dt>Malipo</dt>
            <dd className="text-gold-foreground">TSH {tsh(b.payout)}</dd>
          </div>
        </dl>
      </div>

      {/* Legs with green ticks */}
      <ul className="divide-y overflow-hidden rounded-2xl border bg-card shadow-sm">
        {b.legs.map((leg, i) => (
          <li key={i} className="space-y-1.5 px-4 py-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0 font-semibold">
                ⚽ {leg.match_label.replace(" vs ", " - ")}
              </span>
              <b className="shrink-0">
                {leg.home_score != null && leg.away_score != null
                  ? `${leg.home_score}-${leg.away_score}`
                  : "–"}
              </b>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0 text-muted-foreground">
                {leg.market_name} · <b className="text-foreground">{leg.selection_label}</b>
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <span className="font-bold">{leg.price.toFixed(2)}</span>
                {leg.result === "won" ? (
                  <span className="grid size-5 place-items-center rounded-full bg-primary text-primary-foreground">
                    <Check className="size-3.5" />
                  </span>
                ) : leg.result === "lost" ? (
                  <span className="grid size-5 place-items-center rounded-full bg-destructive text-destructive-foreground">
                    ✕
                  </span>
                ) : (
                  <span className="grid size-5 place-items-center rounded-full bg-muted text-muted-foreground">
                    –
                  </span>
                )}
              </span>
            </div>
          </li>
        ))}
      </ul>

      {/* Show off + join CTA */}
      <ShowOff token={token} payout={b.payout} />
      <div className="rounded-2xl bg-nav p-5 text-center text-nav-foreground">
        <Trophy className="mx-auto size-6 text-gold" />
        <p className="mt-2 font-bold">Wewe pia unaweza kushinda!</p>
        <p className="mt-1 text-sm opacity-80">
          Jisajili WinPari kwa namba yako ya simu, weka dau lako leo.
        </p>
        <Button
          asChild
          className="mt-3 w-full bg-gold font-extrabold text-gold-foreground hover:bg-gold/90"
        >
          <Link to="/auth" search={{ mode: "register" }}>
            JIUNGE SASA
          </Link>
        </Button>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-bold">{value}</dd>
    </div>
  );
}

function CopyCode({ code }: { code: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setDone(true);
      toast.success("Namba ya mkeka imenakiliwa");
      setTimeout(() => setDone(false), 2000);
    } catch {
      toast.error("Nakili namba inayoonekana hapa");
    }
  };
  return (
    <Button variant="outline" size="sm" onClick={copy} className="shrink-0 gap-1.5 font-bold">
      {done ? <Check className="size-4" /> : <Copy className="size-4" />}
      {done ? "Imenakiliwa" : "Nakili"}
    </Button>
  );
}

function ShowOff({ token, payout }: { token: string; payout: number }) {
  const [pending, setPending] = useState(false);
  const showOff = async () => {
    setPending(true);
    try {
      const result = await shareText(
        `UMESHINDA TSH ${tsh(payout)} kwenye WinPari! 🏆 Angalia mkeka wangu:`,
        winningShareUrl(token),
      );
      if (result === "copied") toast.success("Link ya mkeka imenakiliwa — bandika popote!");
    } catch {
      toast.error("Imeshindikana kushare. Jaribu tena.");
    } finally {
      setPending(false);
    }
  };
  return (
    <Button
      onClick={showOff}
      disabled={pending}
      className="h-13 w-full gap-2 bg-gold text-lg font-extrabold text-gold-foreground shadow-lg hover:bg-gold/90"
    >
      <Share2 className="size-5" />
      {pending ? "Inaandaa…" : "ONYESHA USHINDI (SHOW OFF)"}
    </Button>
  );
}
