import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { AuthProvider, useSettings, useAuth } from "@/lib/auth";
import { BetSlipProvider } from "@/lib/betslip";
import { Header } from "@/components/site/Header";
import { BottomNav } from "@/components/site/BottomNav";
import { BetSlipPanel } from "@/components/site/BetSlipPanel";
import { Toaster } from "@/components/ui/sonner";
import { PrefsProvider } from "@/lib/prefs";
import { Footer } from "@/components/site/Footer";
import { CountrySidebar } from "@/components/site/LeagueBrowser";
import { KycNotifications } from "@/components/site/KycNotifications";

function NotFoundComponent() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">This WinPari page doesn't exist.</p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong. Try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "WinPari — Sports Betting" },
      {
        name: "description",
        content: "WinPari: football, basketball, tennis and eFootball betting with live odds.",
      },
      { name: "author", content: "WinPari" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "theme-color", content: "#e60023" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/png", href: "/favicon.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Outfit:wght@400;500;600;700;800&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="sw" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  return (
    <QueryClientProvider client={queryClient}>
      <PrefsProvider>
        <AuthProvider>
          <BetSlipProvider>
            <Layout />
            <KycNotifications />
            <Toaster richColors position="top-center" />
          </BetSlipProvider>
        </AuthProvider>
      </PrefsProvider>
    </QueryClientProvider>
  );
}

function Layout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isAdmin = pathname.startsWith("/admin");
  const isAuth = pathname.startsWith("/auth");
  const isAviator = pathname === "/aviator";
  const isPersonal =
    pathname === "/account" || pathname === "/wallet" || pathname.startsWith("/bet/");
  const settings = useSettings();
  const { isStaff } = useAuth();
  const maintenance = settings.data?.maintenance_mode && !isStaff && !isAdmin && !isAuth;

  return (
    <div
      className={`${isAdmin ? "" : "customer-app"} ${pathname === "/wallet" ? "payment-surface" : ""} min-h-screen pb-20 lg:pb-0`}
    >
      <Header />
      {maintenance ? (
        <div className="mx-auto max-w-lg px-4 py-20 text-center">
          <h1 className="text-4xl font-extrabold uppercase">Under maintenance</h1>
          <p className="mt-2 text-muted-foreground">
            WinPari is being upgraded. Please check back shortly.
          </p>
        </div>
      ) : (
        <div
          className={`mx-auto ${isPersonal ? "max-w-3xl" : "max-w-7xl px-2 py-2 sm:px-4"} ${isAdmin || isAuth || isAviator || isPersonal ? "" : "lg:grid lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[200px_minmax(0,1fr)_280px] lg:gap-3"}`}
        >
          {!isAdmin && !isAuth && !isAviator && !isPersonal && <CountrySidebar />}
          <main className="min-w-0">
            <Outlet />
          </main>
          {!isAdmin && !isAuth && !isAviator && !isPersonal && (
            <aside className="hidden lg:block">
              <div className="sticky top-28">
                <BetSlipPanel />
              </div>
            </aside>
          )}
        </div>
      )}
      <Footer />
      {!isAdmin && <BottomNav />}
    </div>
  );
}
