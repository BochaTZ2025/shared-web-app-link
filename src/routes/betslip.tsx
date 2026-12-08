import { createFileRoute, useRouter } from "@tanstack/react-router";
import { BetSlipPanel } from "@/components/site/BetSlipPanel";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/betslip")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): { code?: string } => {
    const code = search["code"];
    return typeof code === "string" && /^[a-z0-9]{4,12}$/i.test(code)
      ? { code: code.toUpperCase() }
      : {};
  },
  head: () =>
    seo(
      "Betslip",
      "Review your selections, see your payout and place single or multibets on WinPari.",
    ),
  component: BetslipPage,
});

function BetslipPage() {
  const router = useRouter();
  const { code } = Route.useSearch();
  return (
    <div className="mx-auto w-full max-w-lg">
      <BetSlipPanel
        {...(code ? { initialCode: code } : {})}
        onClose={() => router.history.back()}
      />
    </div>
  );
}
