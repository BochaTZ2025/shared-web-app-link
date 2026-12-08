import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/football-sync")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = await authenticateCronRequest(request);
        if (denied) return denied;
        const url = new URL(request.url);
        const body = (await request.json().catch(() => ({}))) as { mode?: string };
        const fixtures = body.mode === "full" || url.searchParams.get("mode") === "full";
        try {
          const { runFootballSync } = await import("@/lib/football.server");
          const r = await runFootballSync({ fixtures });
          return Response.json({
            ok: r.errors.length === 0,
            settled: r.settled,
            updated: r.updated,
            requests: r.requests,
          });
        } catch (e) {
          console.error("football sync failed", e);
          return Response.json(
            { ok: false, error: e instanceof Error ? e.message : "Football sync failed" },
            { status: 500 },
          );
        }
      },
    },
  },
});
