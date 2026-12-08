import { createFileRoute } from "@tanstack/react-router";
import { UpcomingMatches } from "@/components/site/UpcomingMatches";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/upcoming")({
  head: () =>
    seo("Upcoming Matches", "Pre-match odds for upcoming fixtures across all sports at WinPari."),
  component: () => (
    <div>
      <h1 className="sr-only">WinPari · Upcoming Matches</h1>
      <UpcomingMatches />
    </div>
  ),
});
