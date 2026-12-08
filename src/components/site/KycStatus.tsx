import { ShieldCheck, Clock, ShieldAlert, Shield } from "lucide-react";
import { KYC_STATUS_LABELS, type KycStatus } from "@/lib/kyc";

export function KycStatus({ status }: { status: KycStatus }) {
  const Icon =
    status === "verified"
      ? ShieldCheck
      : status === "pending"
        ? Clock
        : status === "rejected"
          ? ShieldAlert
          : Shield;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-bold ${status === "verified" ? "bg-success/15 text-success" : status === "rejected" ? "bg-destructive/15 text-destructive" : status === "pending" ? "bg-gold/15 text-gold" : "bg-muted text-muted-foreground"}`}
    >
      <Icon className="size-4" />
      {KYC_STATUS_LABELS[status]}
    </span>
  );
}
