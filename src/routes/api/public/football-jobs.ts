import { createFileRoute } from "@tanstack/react-router";

const handle = async ({ request }: { request: Request }) => {
  const { footballJobHandler } = await import("@/lib/football-jobs.server");
  return footballJobHandler(request);
};

export const Route = createFileRoute("/api/public/football-jobs")({
  server: { handlers: { GET: handle, POST: handle, PUT: handle } },
});
