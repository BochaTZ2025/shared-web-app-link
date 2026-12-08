import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Search,
  LogOut,
  UserCircle,
  Plus,
  Moon,
  Sun,
  ArrowLeft,
  House,
  CircleHelp,
} from "lucide-react";
import { Logo } from "./Logo";
import { Button } from "@/components/ui/button";
import { useAuth, useWallet, useSettings } from "@/lib/auth";
import { money } from "@/lib/format";
import { usePrefs } from "@/lib/prefs";

const NAV = [
  { to: "/", label: "Sports" },
  { to: "/live", label: "Live" },
  { to: "/aviator", label: "Aviator" },
  { to: "/casino", label: "Casino" },
  { to: "/virtuals", label: "Virtuals" },
  { to: "/promotions", label: "Ofa" },
  { to: "/upcoming", label: "Upcoming" },
  { to: "/help", label: "Msaada" },
] as const;

export function Header() {
  const { user, isStaff, signOut } = useAuth();
  const wallet = useWallet();
  const settings = useSettings();
  const navigate = useNavigate();
  const { t, theme, setTheme, lang, setLang } = usePrefs();
  const location = useRouterState({ select: (s) => s.location });
  const walletPage = location.pathname === "/wallet";
  const accountPage = location.pathname === "/account";
  const ticketPage = location.pathname.startsWith("/bet/");
  const walletTab = new URLSearchParams(location.searchStr).get("tab");
  if (ticketPage)
    return (
      <header className="sticky top-0 z-40 bg-nav text-nav-foreground">
        <div className="mx-auto flex h-16 max-w-3xl items-center gap-3 px-4">
          <Button variant="nav" size="icon" asChild>
            <Link to="/my-bets" aria-label="Rudi kwenye tiketi">
              <ArrowLeft className="size-6" />
            </Link>
          </Button>
          <span className="flex-1 text-xl font-bold">Ticket Details</span>
          <Button variant="nav" size="icon" asChild>
            <Link to="/help" aria-label="Msaada">
              <CircleHelp className="size-6" />
            </Link>
          </Button>
          <Button variant="nav" size="icon" asChild>
            <Link to="/" aria-label="Nyumbani">
              <House className="size-6" />
            </Link>
          </Button>
        </div>
      </header>
    );
  if (walletPage)
    return (
      <header className="sticky top-0 z-40 bg-nav text-nav-foreground">
        <div className="mx-auto flex h-16 max-w-3xl items-center gap-3 px-4">
          <Button variant="nav" size="icon" asChild>
            <Link to="/account" aria-label="Rudi kwenye akaunti">
              <ArrowLeft className="size-6" />
            </Link>
          </Button>
          <h1 className="flex-1 text-xl font-bold">
            {walletTab === "withdraw"
              ? t("withdraw")
              : walletTab === "history"
                ? t("transactions")
                : t("deposit")}
          </h1>
          <Button variant="nav" size="icon" asChild>
            <Link to="/help" aria-label="Msaada">
              <CircleHelp className="size-6" />
            </Link>
          </Button>
          <Button variant="nav" size="icon" asChild>
            <Link to="/" aria-label="Nyumbani">
              <House className="size-6" />
            </Link>
          </Button>
        </div>
      </header>
    );
  if (accountPage)
    return (
      <header className="bg-nav text-nav-foreground">
        <div className="mx-auto flex h-12 max-w-3xl items-center justify-between px-4">
          <Link to="/" aria-label="WinPari home">
            <Logo size={23} />
          </Link>
          <Button variant="nav" size="icon" asChild>
            <Link to="/help" aria-label="Msaada">
              <CircleHelp />
            </Link>
          </Button>
        </div>
      </header>
    );
  return (
    <header className="sticky top-0 z-40 bg-nav text-nav-foreground">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-1 px-3 sm:gap-3">
        <Link to="/" aria-label="WinPari home" className="shrink-0">
          <Logo size={27} />
        </Link>
        <div className="ml-auto flex min-w-0 items-center gap-1">
          <Button variant="nav" size="icon" asChild>
            <Link to="/search" aria-label="Search matches">
              <Search />
            </Link>
          </Button>
          <Button
            variant="nav"
            size="icon"
            className="hidden sm:inline-flex"
            aria-label="Theme"
            title={theme === "dark" ? t("light") : t("dark")}
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            {theme === "dark" ? <Sun /> : <Moon />}
          </Button>
          <Button
            variant="nav"
            size="sm"
            className="hidden sm:inline-flex"
            aria-label="Language"
            onClick={() => setLang(lang === "sw" ? "en" : "sw")}
          >
            {lang === "sw" ? "EN" : "SW"}
          </Button>
          {user ? (
            <>
              <Button
                variant="nav"
                size="sm"
                asChild
                className="border border-nav-foreground/30 px-2 font-bold"
              >
                <Link to="/wallet">
                  <UserCircle className="size-4" />
                  <span className="truncate text-xs text-gold">
                    {wallet.data ? money(wallet.data.balance, wallet.data.currency) : "…"}
                  </span>
                </Link>
              </Button>
              <Button size="icon" variant="nav" asChild className="hidden sm:inline-flex">
                <Link to="/wallet" aria-label="Deposit">
                  <Plus />
                </Link>
              </Button>
              {isStaff && (
                <Button variant="nav" size="sm" asChild className="hidden sm:inline-flex">
                  <Link to="/admin">Admin</Link>
                </Button>
              )}
              <Button
                variant="nav"
                size="icon"
                aria-label="Sign out"
                className="hidden lg:inline-flex"
                onClick={async () => {
                  await signOut();
                  navigate({ to: "/auth", search: { mode: "login" }, replace: true });
                }}
              >
                <LogOut />
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="secondary"
                size="sm"
                asChild
                className="h-7 rounded-sm bg-nav-foreground px-2 text-nav font-bold"
              >
                <Link to="/auth" search={{ mode: "register" }}>
                  {t("join")}
                </Link>
              </Button>
              <Button
                variant="nav"
                size="sm"
                asChild
                className="h-7 rounded-sm border border-nav-foreground/40 px-2"
              >
                <Link to="/auth" search={{ mode: "login" }}>
                  {t("login")}
                </Link>
              </Button>
            </>
          )}
        </div>
      </div>
      <nav className="site-tabs flex overflow-x-auto border-b border-border bg-background text-foreground lg:justify-center">
        {NAV.map((n) => (
          <Link
            key={n.to}
            to={n.to}
            activeOptions={{ exact: n.to === "/" }}
            className="shrink-0 border-b-2 border-transparent px-4 py-2.5 text-xs font-semibold text-muted-foreground"
            activeProps={{ className: "!border-primary !text-primary" }}
          >
            {n.label}
          </Link>
        ))}
      </nav>
      {settings.data?.announcement &&
        !/demo mode|virtual credits/i.test(settings.data.announcement) && (
          <div className="bg-gold px-3 py-1 text-center text-xs font-semibold text-gold-foreground">
            {settings.data.announcement}
          </div>
        )}
    </header>
  );
}
