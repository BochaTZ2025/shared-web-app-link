import { createFileRoute, Link } from "@tanstack/react-router";
import { MonitorPlay } from "lucide-react";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/virtuals")({
  head: () => seo("Virtual Sports", "WinPari virtual sports."),
  component: () => (
    <div className="mx-auto max-w-md py-12 text-center">
      <MonitorPlay className="mx-auto size-10 text-primary" />
      <h1 className="mt-3 text-3xl font-bold">Virtuals</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Virtual sports are not available yet. They will appear here once a licensed provider is
        connected.
      </p>
      <Link to="/casino" className="mt-4 inline-block font-bold text-primary">
        Go to Casino
      </Link>
    </div>
  ),
});
