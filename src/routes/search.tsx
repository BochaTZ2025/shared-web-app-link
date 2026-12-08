import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { MatchList } from "@/components/site/MatchList";
import { PageTitle } from "@/components/site/RequireAuth";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/search")({
  validateSearch: (search: Record<string, unknown>): { q?: string; league?: string } => ({
    ...(typeof search["q"] === "string" ? { q: search["q"].slice(0, 60) } : {}),
    ...(typeof search["league"] === "string" && /^[0-9a-f-]{36}$/i.test(search["league"])
      ? { league: search["league"] }
      : {}),
  }),
  head: () => seo("Search Matches", "Find teams, leagues and matches on WinPari."),
  component: SearchPage,
});

function SearchPage() {
  const { q: initialQuery, league } = Route.useSearch();
  const [text, setText] = useState(initialQuery ?? "");
  const [q, setQ] = useState(initialQuery ?? "");
  useEffect(() => {
    setText(initialQuery ?? "");
    setQ(initialQuery ?? "");
  }, [initialQuery]);
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(t);
  }, [text]);
  return (
    <div>
      <PageTitle title="Search Matches" />
      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          autoFocus
          className="h-11 bg-card pl-9"
          placeholder="Team, league or country…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={60}
        />
      </div>
      {league || q.length >= 2 ? (
        <MatchList
          filter={{ ...(league ? { league } : { search: q }) }}
          empty={`Hakuna mechi kwa ligi hii kwa sasa.`}
        />
      ) : (
        <p className="text-sm text-muted-foreground">Type at least 2 characters.</p>
      )}
    </div>
  );
}
