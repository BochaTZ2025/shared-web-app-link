import { cn } from "@/lib/utils";

const MAP: Record<string, string> = {
  won: "bg-primary/15 text-primary",
  successful: "bg-primary/15 text-primary",
  approved: "bg-primary/15 text-primary",
  active: "bg-primary/15 text-primary",
  open: "bg-primary/15 text-primary",
  live: "bg-live/15 text-live",
  lost: "bg-destructive/15 text-destructive",
  failed: "bg-destructive/15 text-destructive",
  rejected: "bg-destructive/15 text-destructive",
  suspended: "bg-destructive/15 text-destructive",
  pending: "bg-gold/25 text-gold-foreground",
  upcoming: "bg-gold/25 text-gold-foreground",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={cn(
        "inline-block rounded-full px-2 py-0.5 text-[11px] font-bold uppercase",
        MAP[status] ?? "bg-muted text-muted-foreground",
      )}
    >
      {status}
    </span>
  );
}
