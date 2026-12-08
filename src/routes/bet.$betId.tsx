import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState, useRef } from "react";
import { ChevronLeft, ChevronDown, Share2, Link2, Copy, Download } from "lucide-react";
import { toast } from "sonner";
import { RequireAuth } from "@/components/site/RequireAuth";
import { BetStatus, LegDot } from "@/components/site/BetStatus";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchBet, type BetRow } from "@/lib/bets";
import { tsh } from "@/lib/settings-payout";
import { renderReceipt } from "@/lib/receipt";
import { seo } from "@/lib/seo";
import { supabase } from "@/integrations/supabase/client";
import { shareText, winningShareUrl } from "@/lib/share";
import { kickoff, ticketTime } from "@/lib/format";
import { WinningTicketDetails } from "@/components/site/WinningTicketDetails";
import { PendingTicketDetails } from "@/components/site/PendingTicketDetails";

export const Route = createFileRoute("/bet/$betId")({
  ssr: false,
  head: () => ({
    meta: [
      ...seo("Bet details", "Your WinPari bet receipt.").meta,
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <RequireAuth>
      <BetDetail />
    </RequireAuth>
  ),
});

function BetDetail() {
  const receipt = useRef<HTMLDivElement>(null);
  const { betId } = Route.useParams();
  const q = useQuery({
    queryKey: ["bet", betId],
    queryFn: () => fetchBet(betId),
    refetchInterval: 15000,
    refetchOnWindowFocus: true,
  });
  if (q.isLoading) return <Skeleton className="h-96 rounded-xl" />;
  if (!q.data) return <p className="rounded-xl border bg-card p-6 text-center">Bet haipatikani.</p>;
  const b = q.data;
  const won = b.status === "won";
  if (won) return <WinningTicketDetails bet={b} actions={<ShareButton b={b} compact />} />;
  if (b.status === "pending") return <PendingTicketDetails bet={b} />;
  return (
    <div className="mx-auto max-w-lg space-y-3">
      <div className="flex items-center gap-2 border-b bg-nav p-2 text-nav-foreground">
        <Link
          to="/my-bets"
          aria-label="Back"
          className="grid size-9 place-items-center rounded-full hover:bg-muted"
        >
          <ChevronLeft />
        </Link>
        <h1 className="text-base font-bold">Ticket Details #{b.bet_code ?? b.id.slice(0, 8)}</h1>
      </div>
      <div ref={receipt} className="overflow-hidden bg-card">
        <p className="border-b bg-nav px-4 py-3 text-xs font-extrabold text-nav-foreground">
          WinPari · #{b.bet_code ?? b.id.slice(0, 8)}
        </p>
        {won && <WinBanner amount={Number(b.payout)} />}
        <div className="space-y-3 p-4">
          <div className="flex items-center justify-between">
            <p className="text-lg font-bold">
              {b.legs_count > 1 ? "Multibet" : "Single"}{" "}
              <span className="ml-1 rounded-full border px-2 text-sm">{b.legs_count}</span>
            </p>
            <BetStatus status={b.status} className="text-sm" />
          </div>
          <LegCounts legs={b.bet_legs} />
          <Summary b={b} />
          {won && (
            <div data-receipt-exclude="true">
              <ShareButton b={b} />
              <Button
                variant="outline"
                className="mt-2 w-full"
                onClick={async () => {
                  try {
                    const blob = await renderReceipt(b);
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement("a");
                    link.href = url;
                    link.download = `WinPari-BET-${b.bet_code ?? b.id}.png`;
                    link.click();
                    setTimeout(() => URL.revokeObjectURL(url), 30000);
                  } catch {
                    toast.error("Imeshindikana kupakua tiketi.");
                  }
                }}
              >
                <Download />
                Pakua tiketi
              </Button>
            </div>
          )}
          <ul className="divide-y">
            {b.bet_legs.map((l) => {
              const m = l.matches;
              return (
                <li key={l.id} className="ticket-selection py-3 text-sm">
                  <div className="flex items-center justify-between text-muted-foreground">
                    <span>{m ? kickoff(m.kickoff_at) : ""}</span>
                    <span className="flex items-center gap-1.5 text-base font-bold text-foreground">
                      <LegDot result={l.result} />
                      {Number(l.price).toFixed(2)}
                    </span>
                  </div>
                  <div className="mt-1 flex justify-between gap-2">
                    <span className="min-w-0">⚽ {l.match_label.replace(" vs ", " - ")}</span>
                    <b className="shrink-0">
                      {m?.home_score != null
                        ? `${m.home_score}-${m.away_score}`
                        : m?.status === "live"
                          ? "LIVE"
                          : "–"}
                    </b>
                  </div>
                  {m?.leagues?.name && <p className="text-muted-foreground">{m.leagues.name}</p>}
                  <p className="mt-2 bg-muted p-2 text-xs">
                    <span className="text-muted-foreground">Pick: </span>
                    {l.selection_label} @{Number(l.price).toFixed(2)}
                    <br />
                    <span className="text-muted-foreground">Market: </span>
                    {l.market_name}
                  </p>
                </li>
              );
            })}
          </ul>
          <div className="border-t pt-4 text-center text-xs text-muted-foreground">
            <p>
              Dau liliwekwa <time dateTime={b.placed_at}>{ticketTime(b.placed_at)}</time>
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-3">
              {(["pending", "won", "lost", "void"] as const).map((result) => (
                <span key={result} className="flex items-center gap-1">
                  <LegDot result={result} />
                  {{ pending: "Pending", won: "Won", lost: "Lost", void: "Void" }[result]}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function WinBanner({ amount }: { amount: number }) {
  return (
    <div className="relative flex flex-col items-center gap-3 overflow-hidden bg-background px-4 py-8 text-center">
      {Array.from({ length: 14 }).map((_, i) => (
        <span
          key={i}
          className="confetti"
          style={{
            left: `${(i * 7.3) % 100}%`,
            animationDelay: `${(i % 7) * 0.35}s`,
            background: i % 2 ? "var(--gold)" : "var(--primary)",
          }}
        />
      ))}
      <span className="trophy text-7xl" aria-hidden>
        🏆
      </span>
      <div className="relative">
        <p className="text-sm">Hongera kwa ushindi!</p>
        <p className="text-2xl font-extrabold text-primary">TZS {tsh(amount)}</p>
      </div>
    </div>
  );
}

function LegCounts({ legs }: { legs: BetRow["bet_legs"] }) {
  const c = (r: string) => legs.filter((l) => l.result === r).length;
  return (
    <div className="flex gap-2 text-sm font-bold">
      {(["won", "lost", "pending", "void"] as const)
        .filter((r) => c(r) > 0)
        .map((r) => (
          <span key={r} className="flex items-center gap-1.5 rounded-full border px-3 py-0.5">
            <LegDot result={r} />
            {c(r)}
          </span>
        ))}
    </div>
  );
}

function Summary({ b }: { b: BetRow }) {
  const [open, setOpen] = useState(false);
  const net = Math.max(Number(b.gross_win) - Number(b.stake), 0);
  const payout = b.status === "pending" ? b.final_payout : b.payout;
  return (
    <dl className="ticket-summary space-y-2 text-sm">
      <R l="ODDS" v={Number(b.total_odds).toFixed(2)} />
      <R l="STAKE" v={`TSH ${tsh(b.stake)}`} />
      <R l="POTENTIAL WINNINGS" v={`TSH ${tsh(net)}`} />
      <R l={`WIN BONUS (${Number(b.bonus_pct)}%)`} v={`TSH ${tsh(b.win_bonus)}`} />
      <div className="border-y border-border py-2">
        <Button
          variant="ghost"
          onClick={() => setOpen(!open)}
          className="h-auto w-full justify-between whitespace-normal px-0 text-xs"
        >
          <span className="flex items-center gap-1">
            <ChevronDown className={`size-4 transition ${open ? "rotate-180" : ""}`} />
            Withholding Tax {Number(b.tax_rate)}%:
          </span>
          <span>TSH {tsh(b.tax)}</span>
        </Button>
        {open && (
          <p className="mt-1 pl-5 text-xs text-muted-foreground">
            Gross TSH {tsh(b.gross_win)} + bonus − kodi = malipo.
          </p>
        )}
      </div>
      <R l="PAYOUT" v={`TSH ${tsh(b.status === "lost" ? 0 : payout)}`} bold />
    </dl>
  );
}
function R({ l, v, bold }: { l: string; v: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${bold ? "text-base font-bold" : ""}`}>
      <dt>{l}</dt>
      <dd className="shrink-0 font-semibold">{v}</dd>
    </div>
  );
}

function ShareButton({ b, compact = false }: { b: BetRow; compact?: boolean }) {
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const shareLink = async () => {
    setPending(true);
    try {
      let url = shareUrl;
      if (!url) {
        const { data, error } = await supabase.rpc("create_winning_receipt_share", {
          _bet_id: b.id,
        });
        if (error) throw error;
        url = winningShareUrl(data);
        setShareUrl(url);
      }
      const result = await shareText(`Nimeshinda TSH ${tsh(b.payout)} kwenye WinPari! 🏆`, url);
      if (result === "copied") toast.success("Link ya mkeka imenakiliwa");
    } catch {
      toast.error("Imeshindikana kushare link. Jaribu tena.");
    } finally {
      setPending(false);
    }
  };
  const share = async () => {
    try {
      const blob = await renderReceipt(b);
      const file = new File([blob], `winpari-win-${b.bet_code}.png`, { type: "image/png" });
      const text = `Nimeshinda TSH ${tsh(b.payout)} kwenye WinPari! 🏆`;
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], text, title: "WinPari win" });
          return;
        } catch (e) {
          if ((e as DOMException).name === "AbortError") return;
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      toast.success("Picha ya ushindi imepakuliwa. Ibandike WhatsApp au Facebook.");
    } catch {
      toast.error("Imeshindikana kuandaa picha. Jaribu tena.");
    }
  };
  const text = encodeURIComponent(`Nimeshinda TSH ${tsh(b.payout)} kwenye WinPari! 🏆`);
  return (
    <div className="space-y-2">
      {compact ? (
        <div className="grid grid-cols-2 gap-3">
          <Button variant="gold" className="h-12 min-w-0 font-bold" onClick={share}>
            <Share2 />
            Show Off
          </Button>
          <Button className="h-12 min-w-0 font-bold" disabled={pending} onClick={shareLink}>
            <Link2 />
            {pending ? "Inaandaa…" : "Share Link"}
          </Button>
        </div>
      ) : (
        <>
          <Button
            className="h-12 w-full text-base font-bold"
            disabled={pending}
            onClick={shareLink}
          >
            <Link2 />
            {pending ? "Inaandaa…" : "Share link ya mkeka"}
          </Button>
          <Button variant="outline" className="h-12 w-full font-bold" onClick={share}>
            <Share2 />
            Share picha ya ushindi
          </Button>
        </>
      )}
      {shareUrl && (
        <>
          <div className="flex items-center gap-2">
            <input
              aria-label="Link ya mkeka ulioshinda"
              readOnly
              value={shareUrl}
              className="min-w-0 flex-1 rounded-md border bg-muted p-2 text-xs"
            />
            <Button
              variant="outline"
              size="icon"
              aria-label="Nakili link"
              title="Nakili link"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(shareUrl);
                  toast.success("Link imenakiliwa");
                } catch {
                  toast.error("Nakili link inayoonekana hapa");
                }
              }}
            >
              <Copy className="size-4" />
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" asChild>
              <a
                href={`https://wa.me/?text=${text}%0A${encodeURIComponent(shareUrl)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                WhatsApp
              </a>
            </Button>
            <Button variant="outline" asChild>
              <a
                href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}&quote=${text}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Facebook
              </a>
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
