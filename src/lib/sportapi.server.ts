import { parseSportFixtures, sportCalendarDates, type SportFeed } from "./sportapi";

export async function readSportFeed(): Promise<SportFeed> {
  const key = process.env["SPORTAPI_API_KEY"];
  if (!key) return { fixtures: [], error: "SportAPI haijaunganishwa bado." };
  try {
    const batches = await Promise.all(
      sportCalendarDates().map(async (date) => {
        const response = await fetch(`https://sportapi.ai/api/fixtures/date/${date}`, {
          headers: { "X-Api-Key": key, Accept: "application/json" },
          signal: AbortSignal.timeout(15000),
        });
        if (!response.ok) {
          // Never log provider bodies: they may echo credentials.
          console.error(`SportAPI fixtures HTTP ${response.status}`);
          throw new Error(
            response.status === 401
              ? "SportAPI imekataa API key; irekebishe kwenye Secrets."
              : response.status === 429
                ? "Kikomo cha SportAPI kimefikiwa; jaribu baadaye."
                : `SportAPI haipatikani kwa sasa (${response.status}).`,
          );
        }
        return parseSportFixtures(await response.json());
      }),
    );
    return { fixtures: [...new Map(batches.flat().map((f) => [f.id, f])).values()], error: null };
  } catch (error) {
    return {
      fixtures: [],
      error:
        error instanceof Error && error.message.startsWith("SportAPI")
          ? error.message
          : "SportAPI haipatikani kwa sasa; jaribu baadaye.",
    };
  }
}
