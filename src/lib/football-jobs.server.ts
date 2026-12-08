import { Inngest } from "inngest";
import { serve } from "inngest/edge";

export function footballJobHandler(request: Request) {
  const signingKey = process.env["INNGEST_SIGNING_KEY"];
  if (!signingKey)
    return Promise.resolve(Response.json({ error: "Scheduler not configured" }, { status: 503 }));
  const client = new Inngest({ id: "winpari-football", signingKey, isDev: false });
  const sync = client.createFunction(
    {
      id: "verified-football-results",
      triggers: [{ cron: "*/5 * * * *" }],
      concurrency: 1,
      retries: 2,
    },
    async ({ step }) =>
      step.run("import-and-settle-verified-results", async () => {
        const { runApiFootballSync } = await import("./apifootball.server");
        // A single schedule refreshes fixtures/prices hourly and results every five minutes.
        return runApiFootballSync({ fixtures: new Date().getUTCMinutes() < 5 });
      }),
  );
  return serve({ client, functions: [sync] })(request);
}
