import { createFileRoute } from "@tanstack/react-router";
import { MatchList } from "@/components/site/MatchList";
import { PageTitle } from "@/components/site/RequireAuth";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/live")({
  head: () =>
    seo(
      "Live Matches",
      "Bet in-play on live football, basketball, tennis and eFootball matches at WinPari.",
    ),
  component: () => (
    <div>
      <PageTitle title="Live Matches" />
      <MatchList
        filter={{ status: "live" }}
        allMarkets
        empty="Hakuna mechi za Live kwa sasa. Angalia mechi zinazokuja."
      />
    </div>
  ),
});
