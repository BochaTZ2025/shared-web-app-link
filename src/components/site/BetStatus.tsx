import { cn } from "@/lib/utils";
const M: Record<string, string> = {
  won: "bg-primary text-primary-foreground",
  lost: "bg-destructive text-destructive-foreground",
  pending: "bg-gold text-gold-foreground",
  void: "bg-muted text-muted-foreground border",
};
export function BetStatus({ status, className }: { status: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-3 py-0.5 text-xs font-bold capitalize",
        M[status] ?? M["void"],
        className,
      )}
    >
      {status}
    </span>
  );
}
export function LegDot({ result }: { result: string }) {
  const c =
    result === "won"
      ? "bg-primary"
      : result === "lost"
        ? "bg-destructive"
        : result === "void"
          ? "bg-muted-foreground/40"
          : "bg-gold";
  return <span className={cn("inline-block size-2.5 rounded-full", c)} />;
}
