import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import {
  ChevronRight,
  ClipboardList,
  Gift,
  HelpCircle,
  Languages,
  Mail,
  Receipt,
  Smartphone,
  SunMoon,
  Phone,
  ShieldCheck,
  Eye,
  EyeOff,
  Wallet,
  Settings,
  ArrowDownToLine,
} from "lucide-react";
import { useAuth, useSettings, useWallet } from "@/lib/auth";
import { usePrefs } from "@/lib/prefs";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { money } from "@/lib/format";
import { seo } from "@/lib/seo";
import { useQuery } from "@tanstack/react-query";
import { fetchAgentDashboard } from "@/lib/agents";
import { kycQueryOptions } from "@/lib/kyc-query";
import { KycStatus } from "@/components/site/KycStatus";
import type { KycStatus as Status } from "@/lib/kyc";

export const Route = createFileRoute("/account")({
  ssr: false,
  head: () =>
    seo(
      "Akaunti / Account",
      "Mipangilio ya akaunti: lugha, mwonekano wa giza au mwanga, pochi na msaada.",
    ),
  component: Account,
});

function Row({
  icon,
  label,
  right,
  to,
}: {
  icon: ReactNode;
  label: string;
  right?: ReactNode;
  to?: string;
}) {
  const inner = (
    <>
      <span className="text-foreground/80 [&_svg]:size-6">{icon}</span>
      <span className="flex-1 text-base">{label}</span>
      {right ?? (to && <ChevronRight className="size-5 text-muted-foreground" />)}
    </>
  );
  const cls = "flex items-center gap-4 px-4 py-3.5";
  return to ? (
    <Link to={to} className={cls}>
      {inner}
    </Link>
  ) : (
    <div className={cls}>{inner}</div>
  );
}

function Account() {
  const { user, signOut } = useAuth();
  const agent = useQuery({
    queryKey: ["agent-dashboard", user?.id],
    queryFn: fetchAgentDashboard,
    enabled: !!user,
  });
  const kyc = useQuery({ ...kycQueryOptions(user?.id ?? "signed-out"), enabled: !!user });
  const wallet = useWallet();
  const s = useSettings().data;
  const { t, lang, setLang, theme, setTheme } = usePrefs();
  const navigate = useNavigate();
  const sw = lang === "sw";
  const card = "divide-y divide-border border-y bg-card";
  const phone = user?.email?.split("@")[0];
  const [showBalance, setShowBalance] = useState(false);

  return (
    <div className="pb-6">
      <section className="space-y-6 bg-account-background px-4 py-7 text-account-foreground sm:px-8">
        <div className="flex items-center gap-4">
          <div className="grid size-14 shrink-0 place-items-center rounded-full bg-account-panel">
            <Smartphone className="size-7" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-bold">
              {user && phone ? `+${phone}` : "WinPari"}
            </h1>
            <p className="mt-1 text-sm text-account-muted">{t("account")}</p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Mipangilio"
            onClick={() =>
              document.getElementById("account-settings")?.scrollIntoView({ behavior: "smooth" })
            }
          >
            <Settings className="size-6" />
          </Button>
        </div>
        {user ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <span>{sw ? "Salio lote" : "Total Balance"}</span>
              <div className="flex items-center gap-2">
                <span className="text-xl font-bold">
                  {showBalance
                    ? money(wallet.data?.balance, wallet.data?.currency ?? s?.currency)
                    : `${wallet.data?.currency ?? s?.currency ?? "TZS"} *****`}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={showBalance ? "Ficha salio" : "Onyesha salio"}
                  onClick={() => setShowBalance((v) => !v)}
                >
                  {showBalance ? <Eye /> : <EyeOff />}
                </Button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Button className="h-14 rounded-sm text-base font-bold" asChild>
                <Link to="/wallet" search={{ tab: "deposit" }}>
                  <Wallet />
                  {t("deposit")}
                </Link>
              </Button>
              <Button
                variant="outline"
                className="h-14 rounded-sm border-2 border-primary bg-transparent text-base font-bold text-primary"
                asChild
              >
                <Link to="/wallet" search={{ tab: "withdraw" }}>
                  <ArrowDownToLine />
                  {t("withdraw")}
                </Link>
              </Button>
            </div>
          </>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Button variant="outline" className="h-12" asChild>
              <Link to="/auth" search={{ mode: "login" }}>
                {t("login")}
              </Link>
            </Button>
            <Button className="h-12" asChild>
              <Link to="/auth" search={{ mode: "register" }}>
                {t("join")}
              </Link>
            </Button>
          </div>
        )}
        <div className="grid grid-cols-3 divide-x divide-account-muted/30 rounded-lg bg-account-panel py-4 text-center text-xs">
          <Link to="/my-bets" className="flex flex-col items-center gap-2 px-2">
            <ClipboardList className="size-6" />
            {t("myBets")}
          </Link>
          <Link
            to="/wallet"
            search={{ tab: "history" }}
            className="flex flex-col items-center gap-2 px-2"
          >
            <Receipt className="size-6" />
            {t("transactions")}
          </Link>
          <Link to="/promotions" className="flex flex-col items-center gap-2 px-2">
            <Gift className="size-6" />
            {sw ? "Zawadi" : "Rewards"}
          </Link>
        </div>
      </section>
      <div id="account-settings" className="account-menu divide-y divide-border">
        <Row
          icon={<Languages />}
          label={sw ? "Badili Lugha" : "Change Language"}
          right={
            <div className="flex rounded-full bg-muted p-1 text-sm font-semibold">
              {(["en", "sw"] as const).map((l) => (
                <Button
                  variant="ghost"
                  size="sm"
                  key={l}
                  onClick={() => setLang(l)}
                  className={`px-3 uppercase ${lang === l ? "bg-card shadow" : "text-muted-foreground"}`}
                >
                  {l}
                </Button>
              ))}
            </div>
          }
        />
        {user && (
          <Row icon={<ClipboardList />} label={sw ? "Bets Zangu" : "My Bets"} to="/my-bets" />
        )}
        {user && (
          <Row icon={<Receipt />} label={sw ? "Taarifa ya Miamala" : "Statement"} to="/wallet" />
        )}
        {user && kyc.data?.kyc_unlocked && (
          <div className="border-t px-4 py-3.5">
            <div className="flex flex-wrap items-center gap-3">
              <ShieldCheck className="size-6 text-success" />
              <span className="flex-1 font-semibold">KYC / Verify</span>
              {kyc.data.kyc_status === "not_verified" ? (
                <Button variant="kyc" asChild>
                  <Link to="/kyc">Verify Now</Link>
                </Button>
              ) : (
                <Link to="/kyc">
                  <KycStatus status={kyc.data.kyc_status as Status} />
                </Link>
              )}
            </div>
            {kyc.data.kyc_status === "pending" && (
              <p className="mt-2 text-sm text-muted-foreground">Nyaraka zako zinakaguliwa.</p>
            )}
            {kyc.data.kyc_status === "rejected" && (
              <p className="mt-2 break-words text-sm text-destructive">
                {kyc.data.application?.rejection_reason}
              </p>
            )}
          </div>
        )}
        {agent.data && <Row icon={<ClipboardList />} label="Agent Dashboard" to="/agent" />}
        <Row icon={<Gift />} label={sw ? "Zawadi" : "Rewards"} to="/promotions" />
        <Row
          icon={<SunMoon />}
          label={sw ? "Mwonekano wa Giza" : "Dark Theme"}
          right={
            <Switch
              checked={theme === "dark"}
              onCheckedChange={(v) => setTheme(v ? "dark" : "light")}
            />
          }
        />
      </div>

      <div className="account-menu divide-y divide-border">
        <Row icon={<HelpCircle />} label={sw ? "Kituo cha Msaada" : "Help Center"} to="/help" />
        <a href="tel:0708989251" className="flex items-center gap-4 px-4 py-3.5">
          <Phone className="size-6 text-foreground/80" />
          <span className="flex-1">{sw ? "Piga Simu" : "Call Us"}</span>
          <span className="text-sm text-muted-foreground">0708989251</span>
        </a>
        {s?.support_email && (
          <a href={`mailto:${s.support_email}`} className="flex items-center gap-4 px-4 py-3.5">
            <Mail className="size-6 text-foreground/80" />
            <span className="flex-1">Email</span>
            <span className="text-sm text-muted-foreground">{s.support_email}</span>
          </a>
        )}
      </div>

      {user && (
        <Button
          variant="secondary"
          className="h-12 w-full text-destructive"
          onClick={async () => {
            await signOut();
            navigate({ to: "/auth", search: { mode: "login" }, replace: true });
          }}
        >
          {t("signOut")}
        </Button>
      )}
    </div>
  );
}
