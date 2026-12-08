import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePrefs } from "@/lib/prefs";
import cover from "@/assets/aviator-cover.jpg";

export function AviatorFeature() {
  const { lang } = usePrefs();
  return (
    <section
      aria-label="Aviator"
      className="relative isolate min-h-60 overflow-hidden bg-aviator text-aviator-foreground sm:min-h-72"
    >
      <img
        src={cover}
        alt="Ndege nyekundu ya Aviator ikipaa juu ya mawingu"
        width={1536}
        height={1024}
        className="absolute inset-0 -z-20 h-full w-full object-cover object-[65%_45%]"
      />
      <div className="aviator-cover-shade absolute inset-0 -z-10" />
      <div className="flex min-h-60 flex-col items-start justify-center px-5 py-7 sm:min-h-72 sm:px-8">
        <p className="text-xs font-bold text-gold">WinPari</p>
        <h2 className="mt-1 font-display text-5xl font-extrabold italic leading-none sm:text-6xl">
          AVIATOR
        </h2>
        <Button asChild variant="gold" className="mt-6 h-11 gap-3 px-5 normal-case">
          <Link to="/aviator">
            {lang === "sw" ? "Fungua Aviator" : "Open Aviator"}
            <ArrowUpRight />
          </Link>
        </Button>
      </div>
    </section>
  );
}
