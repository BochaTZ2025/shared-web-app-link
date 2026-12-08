import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight, Flame, Gamepad2, Gift, Search, Star, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { seo } from "@/lib/seo";
import { Input } from "@/components/ui/input";
import { AviatorFeature } from "@/components/site/AviatorFeature";
import aviatorCover from "@/assets/aviator-cover.jpg";

export const Route = createFileRoute("/casino")({
  head: () => seo("Casino & Games", "Explore WinPari games, slots and crash games."),
  component: Casino,
});

const filters = [
  { label: "Home", icon: Gamepad2 },
  { label: "All", icon: null },
  { label: "Popular", icon: Star },
  { label: "Hot", icon: Flame },
  { label: "New", icon: Zap },
];

type Game = {
  id: string;
  title: string;
  category: string;
  image_url: string | null;
  game_url: string | null;
};

function Casino() {
  const [search, setSearch] = useState("");
  const [cat, setCat] = useState("All");
  const q = useQuery({
    queryKey: ["casino-games"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("casino_games")
        .select("id,title,category,image_url,game_url")
        .eq("active", true)
        .order("sort");
      if (error) throw error;
      return data as Game[];
    },
  });
  const games = (q.data ?? [])
    .filter((g) => cat === "All" || cat === "Home" || g.category === cat)
    .filter((g) => g.title.toLowerCase().includes(search.toLowerCase()));
  return (
    <div className="min-h-[calc(100vh-8rem)] bg-background text-foreground">
      <h1 className="mb-4 font-display text-xl font-extrabold">
        WinPari <span className="text-primary">KASINO</span>
      </h1>
      <div className="relative mb-3">
        <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
        <Input
          aria-label="Search casino games"
          placeholder="Tafuta game"
          className="pl-9"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <AviatorFeature />

      <div className="overflow-x-auto border-b border-border bg-background py-3">
        <div className="mx-auto flex min-w-max max-w-7xl gap-2">
          {filters.map(({ label, icon: Icon }, index) => (
            <Button
              key={label}
              variant={cat === label || (cat === "All" && index === 0) ? "default" : "outline"}
              className="rounded-md px-5"
              size="sm"
              onClick={() => setCat(label)}
            >
              {Icon && <Icon />}
              {label}
            </Button>
          ))}
        </div>
      </div>

      <section className="mx-auto max-w-7xl py-3">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-black">Michezo ya kasino</h2>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-3">
          {games.map((game) => (
            <GameCard key={game.id} {...game} />
          ))}
          {q.isSuccess && games.length === 0 && (
            <p className="col-span-full py-8 text-center text-sm">Hakuna games bado.</p>
          )}
        </div>
      </section>

      <div className="border-t border-border py-3 text-sm text-muted-foreground">
        18+ · Cheza kwa uwajibikaji
      </div>
    </div>
  );
}

function GameCard({ title, category, image_url, game_url }: Game) {
  const inner = (
    <>
      <div className="relative aspect-square overflow-hidden">
        {image_url || /aviator/i.test(title) ? (
          <img
            src={/aviator/i.test(title) ? aviatorCover : (image_url ?? "")}
            alt={title}
            loading="lazy"
            width={816}
            height={816}
            className="h-full w-full object-cover transition motion-safe:group-hover:scale-105"
          />
        ) : (
          <div className="h-full w-full bg-muted" />
        )}
        <span className="absolute left-2 top-2 rounded-md bg-nav/85 px-2.5 py-1 text-[10px] font-bold uppercase text-nav-foreground">
          {category}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2 p-2.5 text-card-foreground">
        <span className="truncate text-xs font-bold">{title}</span>
        <ChevronRight className="size-4 shrink-0 text-primary" />
      </div>
    </>
  );
  const cls =
    "group overflow-hidden rounded-md border border-border bg-card transition-colors hover:border-primary";
  if (game_url === "/aviator")
    return (
      <Link to="/aviator" className={cls}>
        {inner}
      </Link>
    );
  return game_url ? (
    <a href={game_url} target="_blank" rel="noopener noreferrer" className={cls}>
      {inner}
    </a>
  ) : (
    <Link to="/wallet" className={cls}>
      {inner}
    </Link>
  );
}

export default Casino;
