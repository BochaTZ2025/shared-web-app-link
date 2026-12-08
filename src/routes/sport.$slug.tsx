import { createFileRoute } from "@tanstack/react-router";
import { MatchList } from "@/components/site/MatchList";
import { PageTitle } from "@/components/site/RequireAuth";
import { seo } from "@/lib/seo";

const NAMES: Record<string, string> = {
  football: "Football",
  basketball: "Basketball",
  tennis: "Tennis",
  efootball: "eFootball",
};

export const Route = createFileRoute("/sport/$slug")({
  head: ({ params }) => {
    const n = NAMES[params.slug] ?? "Sports";
    return seo(`${n} Betting`, `${n} odds, live matches and upcoming fixtures on WinPari.`);
  },
  component: SportPage,
});

function SportPage() {
  const { slug } = Route.useParams();
  return (
    <div className="space-y-6">
      <PageTitle title={NAMES[slug] ?? slug} />
      <div>
        <h2 className="mb-2 text-xl font-bold uppercase text-live">Live</h2>
        <MatchList filter={{ sport: slug, status: "live" }} allMarkets empty="No live matches." />
      </div>
      <div>
        <h2 className="mb-2 text-xl font-bold uppercase">Upcoming</h2>
        <MatchList filter={{ sport: slug, status: "upcoming" }} allMarkets />
      </div>
    </div>
  );
}
