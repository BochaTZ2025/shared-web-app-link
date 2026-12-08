import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { kycQueryOptions } from "@/lib/kyc-query";

export function KycNotifications() {
  const { user } = useAuth();
  const query = useQuery({ ...kycQueryOptions(user?.id ?? "signed-out"), enabled: !!user });
  useEffect(() => {
    const application = query.data?.application;
    if (!user || !application || !["verified", "rejected"].includes(application.status)) return;
    const key = `kyc-notice:${user.id}:${application.id}:${application.status}`;
    if (localStorage.getItem(key)) return;
    if (application.status === "verified")
      toast.success("KYC yako imethibitishwa — VERIFIED.", { duration: 10000 });
    else
      toast.error(`KYC imekataliwa: ${application.rejection_reason ?? "Wasiliana na msaada."}`, {
        duration: 15000,
      });
    localStorage.setItem(key, "seen");
  }, [query.data, user]);
  return null;
}
