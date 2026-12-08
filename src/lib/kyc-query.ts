import { queryOptions } from "@tanstack/react-query";
import { getMyKyc } from "@/lib/kyc.functions";

export const kycQueryOptions = (userId: string) =>
  queryOptions({
    queryKey: ["kyc", userId],
    queryFn: () => getMyKyc(),
    staleTime: 0,
    refetchInterval: 5000,
  });
