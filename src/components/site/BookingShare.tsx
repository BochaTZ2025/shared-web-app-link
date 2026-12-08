import { useRef, useState } from "react";
import { Copy, Download, Link2, MessageCircle, Send, Facebook, ZoomIn } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import type { Selection } from "@/lib/betslip";
import type { Payout } from "@/lib/payout";
import { bookingShareUrl, shareText } from "@/lib/share";
import { tsh } from "@/lib/settings-payout";

export function BookingShare({
  code,
  selections,
  stake,
  payout,
  open,
  onOpenChange,
  onLoad,
}: {
  code: string;
  selections: Selection[];
  stake: number;
  payout: Payout;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLoad: () => void;
}) {
  const ticket = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const url = bookingShareUrl(code);
  const text = `WinPari — Booking Code: ${code}`;
  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success("Imenakiliwa");
    } catch {
      toast.error("Imeshindikana kunakili. Jaribu tena.");
    }
  };
  const save = async () => {
    if (!ticket.current || saving) return;
    setSaving(true);
    try {
      const { toBlob } = await import("html-to-image");
      const blob = await toBlob(ticket.current, { pixelRatio: 3 });
      if (!blob) throw new Error("Image unavailable");
      const imageUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = imageUrl;
      a.download = `WinPari-${code}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(imageUrl), 30000);
      toast.success("Picha ya mkeka imepakuliwa");
    } catch {
      toast.error("Imeshindikana kupakua picha. Jaribu tena.");
    } finally {
      setSaving(false);
    }
  };
  const socials = [
    {
      name: "X",
      href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`,
      icon: <span className="text-xl font-bold">𝕏</span>,
      tone: "share-x",
    },
    {
      name: "Telegram",
      href: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`,
      icon: <Send className="size-5" />,
      tone: "share-telegram",
    },
    {
      name: "WhatsApp",
      href: `https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`,
      icon: <MessageCircle className="size-5" />,
      tone: "share-whatsapp",
    },
    {
      name: "Facebook",
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
      icon: <Facebook className="size-5" />,
      tone: "share-facebook",
    },
  ];
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value) setExpanded(false);
        onOpenChange(value);
      }}
    >
      <DialogContent className="booking-share payment-surface gap-4 p-4">
        <DialogTitle className="pr-8 text-sm">Share mkeka</DialogTitle>
        <DialogDescription className="sr-only">Booking Code {code}</DialogDescription>
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            className="relative h-24 w-20 shrink-0 overflow-hidden rounded-none border p-0"
            aria-label="Angalia picha ya mkeka"
            onClick={() => setExpanded(!expanded)}
          >
            <div className="pointer-events-none w-full self-stretch text-left">
              <div className="bg-nav px-1 py-1 text-[9px] font-bold text-nav-foreground">
                WinPari
              </div>
              <div className="bg-account-background p-1 text-center text-[8px] text-account-foreground">
                Booking Code
                <br />
                <b className="text-primary">{code}</b>
              </div>
              {selections.slice(0, 2).map((s) => (
                <p key={s.oddId} className="truncate border-b p-1 text-[7px]">
                  {s.matchLabel}
                </p>
              ))}
            </div>
            <ZoomIn className="absolute size-6 text-primary" />
          </Button>
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">Booking Code</p>
            <div className="flex items-center gap-1">
              <b className="break-all text-2xl">{code}</b>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Nakili booking code"
                title="Nakili booking code"
                onClick={() => copy(code)}
              >
                <Copy className="size-4" />
              </Button>
            </div>
            <Button variant="link" className="h-7 p-0 text-primary" onClick={onLoad}>
              Load Code
            </Button>
          </div>
        </div>
        <div
          className={expanded ? "max-h-[48dvh] overflow-y-auto border" : "booking-image-staging"}
        >
          <div ref={ticket} className="booking-ticket w-full">
            <header className="flex items-center justify-between bg-nav px-3 py-2 text-nav-foreground">
              <b className="text-lg italic">WinPari</b>
              <span className="text-xs">Betslip · TZS</span>
            </header>
            <div className="bg-account-background px-4 py-4 text-account-foreground">
              <p className="text-center text-xs">Booking Code</p>
              <p className="mt-1 text-center text-2xl font-bold text-primary">{code}</p>
              <dl className="mt-3 space-y-1 text-xs">
                <TicketRow label="Odds" value={payout.totalOdds.toFixed(2)} />
                <TicketRow label="Win Bonus" value={`${payout.bonusPct}%`} />
              </dl>
            </div>
            <div className="px-3 py-2">
              <p className="booking-ticket-band px-2 py-1 text-xs">Makadirio ya dau · TZS</p>
              <dl className="space-y-1 p-2 text-xs">
                <TicketRow label="Stake" value={tsh(stake)} />
                <TicketRow label="Bonus" value={tsh(payout.bonus)} />
                <TicketRow label="Tax" value={tsh(payout.tax)} />
                <TicketRow label="To Win" value={tsh(payout.payout)} />
              </dl>
              <p className="booking-ticket-band px-2 py-1 text-xs">Selections</p>
              <ul className="divide-y">
                {selections.map((s) => (
                  <li key={s.oddId} className="py-2 text-xs">
                    <div className="flex justify-between gap-3 font-bold">
                      <span className="min-w-0 break-words">⚽ {s.label}</span>
                      <span>{s.price.toFixed(2)}</span>
                    </div>
                    <p className="mt-1 break-words">{s.matchLabel}</p>
                    <p className="text-muted-foreground">{s.marketName}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
        {expanded && (
          <Button className="w-full rounded-none" onClick={onLoad}>
            Load to Betslip
          </Button>
        )}
        <div className="grid grid-cols-6 gap-1 border-t pt-4">
          <ShareAction label="Save Image" disabled={saving} onClick={save}>
            <Download className="size-5" />
          </ShareAction>
          <ShareAction label="Copy Link" onClick={() => copy(url)}>
            <Link2 className="size-5" />
          </ShareAction>
          {socials.map((s) => (
            <a
              key={s.name}
              className="flex min-w-0 flex-col items-center gap-2 text-center text-[9px]"
              href={s.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Share ${s.name}`}
              title={s.name}
            >
              <span className={`grid size-9 place-items-center rounded-full ${s.tone}`}>
                {s.icon}
              </span>
              {s.name}
            </a>
          ))}
        </div>
        <Button
          variant="ghost"
          className="h-8 text-xs"
          onClick={async () => {
            try {
              await shareText(text, url);
            } catch {
              toast.error("Imeshindikana kushare");
            }
          }}
        >
          Share nyingine
        </Button>
      </DialogContent>
    </Dialog>
  );
}

function TicketRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt>{label}</dt>
      <dd className="font-bold">{value}</dd>
    </div>
  );
}
function ShareAction({
  label,
  children,
  onClick,
  disabled,
}: {
  label: string;
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <Button
      variant="ghost"
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      title={label}
      className="h-auto min-w-0 flex-col gap-2 px-0 text-[9px] font-normal"
    >
      <span className="grid size-9 place-items-center rounded-full bg-muted">{children}</span>
      {label}
    </Button>
  );
}
