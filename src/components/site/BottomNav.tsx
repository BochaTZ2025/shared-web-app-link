import { Link, useNavigate } from "@tanstack/react-router";
import { Menu, House, Receipt, Ticket, User, Gamepad2 } from "lucide-react";
import { useBetSlip } from "@/lib/betslip";
import { useAuth, useSettings } from "@/lib/auth";
import { usePrefs } from "@/lib/prefs";
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from "@/components/ui/sheet";
import { LeagueBrowser } from "@/components/site/LeagueBrowser";
import { Button } from "@/components/ui/button";
import { useState } from "react";

const MENU = [
  { to: "/", label: "Home" },
  { to: "/live", label: "Live" },
  { to: "/upcoming", label: "Sports" },
  { to: "/casino", label: "Casino" },
  { to: "/virtuals", label: "Virtuals" },
  { to: "/promotions", label: "Promotions" },
  { to: "/wallet", label: "Wallet" },
  { to: "/help", label: "Help" },
] as const;

export function BottomNav() {
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();
  const { selections } = useBetSlip();
  const { user } = useAuth();
  const settings = useSettings();
  const hp = (
    settings.data as unknown as { homepage?: { strip_text?: string; strip_url?: string } }
  )?.homepage;
  const { t } = usePrefs();
  const item = "flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] text-muted-foreground";
  const active = { className: "!text-nav-foreground border-b-4 border-nav" };
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 lg:hidden">
      <Button
        asChild
        size="icon"
        className="absolute bottom-20 right-3 size-12 rounded-full shadow-lg"
      >
        <Link to="/betslip" aria-label={`Fungua mkeka, machaguo ${selections.length}`}>
          <Receipt className="size-6" />
          <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-foreground text-[10px] text-background">
            {selections.length}
          </span>
        </Link>
      </Button>
      {hp?.strip_text && (
        <a
          href={hp.strip_url || "/promotions"}
          className="block truncate bg-gold px-3 py-1 text-center text-xs font-bold text-gold-foreground"
        >
          {hp.strip_text}
        </a>
      )}
      <nav className="sport-bottom-nav flex pb-[env(safe-area-inset-bottom)]">
        <Link to="/" activeOptions={{ exact: true }} className={item} activeProps={active}>
          <House className="size-6" />
          Home
        </Link>
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger asChild>
            <Button variant="nav" className={`${item} h-auto rounded-none`}>
              <Menu className="size-6" />
              A–Z Menu
            </Button>
          </SheetTrigger>
          <SheetContent
            side="left"
            className="flex w-full max-w-sm flex-col gap-0 p-0"
            aria-describedby={undefined}
          >
            <SheetTitle className="shrink-0 border-b px-4 py-4 pr-12">WinPari</SheetTitle>
            <LeagueBrowser
              onSelect={(league) => {
                setMenuOpen(false);
                navigate({ to: "/search", search: { q: league.name } });
              }}
            />
            <div className="grid shrink-0 grid-cols-4 border-t py-2">
              {MENU.filter((m) => ["/", "/wallet", "/help", "/promotions"].includes(m.to)).map(
                (m) => (
                  <Button key={m.to} asChild variant="ghost" size="sm" className="text-[10px]">
                    <Link to={m.to} onClick={() => setMenuOpen(false)}>
                      {m.label}
                    </Link>
                  </Button>
                ),
              )}
            </div>
          </SheetContent>
        </Sheet>
        <Link to="/casino" className={item} activeProps={active}>
          <Gamepad2 className="size-6" />
          Games
        </Link>
        <Link to="/my-bets" className={item} activeProps={active}>
          <Ticket className="size-6" />
          {t("myBets")}
        </Link>
        <Link to="/account" className={item} activeProps={active}>
          <User className="size-6" />
          Me
        </Link>
      </nav>
    </div>
  );
}
