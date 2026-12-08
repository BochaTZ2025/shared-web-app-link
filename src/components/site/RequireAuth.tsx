import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export function RequireAuth({ children, staff }: { children: ReactNode; staff?: boolean }) {
  const { user, loading, isStaff } = useAuth();
  if (loading) return <Skeleton className="h-64 rounded-xl" />;
  if (!user)
    return (
      <div className="mx-auto max-w-md py-12 text-center">
        <h2 className="text-2xl font-bold">Log in to WinPari</h2>
        <p className="mt-2 text-sm text-muted-foreground">You need an account to view this page.</p>
        <Button className="mt-4" asChild>
          <Link to="/auth" search={{ mode: "login" }}>
            Log in
          </Link>
        </Button>
      </div>
    );
  if (staff && !isStaff)
    return (
      <div className="mx-auto max-w-md py-12 text-center">
        <h2 className="text-2xl font-bold">Access denied</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Your account does not have WinPari admin permissions.
        </p>
      </div>
    );
  return <>{children}</>;
}

export function PageTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="mb-3 border-b border-border pb-3">
      <h1 className="text-xl font-bold">{title}</h1>
      {sub && <p className="text-sm text-muted-foreground">{sub}</p>}
    </div>
  );
}
