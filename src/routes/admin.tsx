import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import {
  LayoutDashboard,
  Trophy,
  Layers,
  Users,
  Wallet,
  Gavel,
  Settings,
  ScrollText,
  Gamepad2,
  Receipt,
  Gift,
  ShieldCheck,
  MessageSquare,
} from "lucide-react";
import { RequireAuth } from "@/components/site/RequireAuth";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/admin")({
  ssr: false,
  head: () => ({
    ...seo("Admin Panel", "WinPari administration dashboard."),
    meta: [
      ...seo("Admin Panel", "WinPari administration dashboard.").meta,
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminLayout,
});

const TABS = [
  { to: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { to: "/admin/bets", label: "All Bets", icon: Receipt },
  { to: "/admin/matches", label: "Matches & Odds", icon: Trophy },
  { to: "/admin/casino", label: "Casino Games", icon: Gamepad2, Receipt },
  { to: "/admin/catalog", label: "Sports & Teams", icon: Layers },
  { to: "/admin/users", label: "Users", icon: Users },
  { to: "/admin/agents", label: "AGENT MANAGEMENT", icon: Users },
  { to: "/admin/kyc", label: "KYC Management", icon: ShieldCheck },
  { to: "/admin/wallets", label: "Wallet Management", icon: Wallet },
  { to: "/admin/payments", label: "Withdrawals & Payments", icon: Receipt },
  { to: "/admin/sms", label: "SMS za wateja", icon: MessageSquare },
  { to: "/admin/settlements", label: "Settlements", icon: Gavel },
  { to: "/admin/bonuses", label: "Bonuses & Promotions", icon: Gift },
  { to: "/admin/settings", label: "Settings", icon: Settings },
  { to: "/admin/audit", label: "Audit log", icon: ScrollText, Gamepad2, Receipt },
] as const;

function AdminLayout() {
  return (
    <RequireAuth staff>
      <div className="lg:grid lg:grid-cols-[220px_1fr] lg:gap-6">
        <nav className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-nav p-2 lg:mb-0 lg:h-fit lg:flex-col">
          <p className="hidden px-3 py-2 font-display text-lg font-bold text-gold lg:block">
            WinPari ADMIN
          </p>
          {TABS.map((t) => (
            <Link
              key={t.to}
              to={t.to}
              activeOptions={{ exact: "exact" in t }}
              className="flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold text-nav-foreground/75 hover:bg-nav-foreground/10"
              activeProps={{ className: "!bg-primary !text-primary-foreground" }}
            >
              <t.icon className="size-4" /> {t.label}
            </Link>
          ))}
        </nav>
        <div className="min-w-0">
          <Outlet />
        </div>
      </div>
    </RequireAuth>
  );
}
