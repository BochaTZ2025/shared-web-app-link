import { z } from "zod";

export const sportFixtureSchema = z.object({
  id: z.number().int(),
  home_team: z.string(),
  away_team: z.string(),
  kickoff_utc: z.string().datetime({ offset: true }),
  league_name: z.string(),
  league_zone: z.string().default(""),
  status: z.string(),
  home_score: z.number().nullable(),
  away_score: z.number().nullable(),
  minute: z.union([z.string(), z.number()]).nullable().optional(),
});
export type SportFixture = z.infer<typeof sportFixtureSchema>;
export type SportFeed = { fixtures: SportFixture[]; error: string | null };

export function parseSportFixtures(input: unknown, now = Date.now()): SportFixture[] {
  const response = z.object({ success: z.literal(true), data: z.array(z.unknown()) }).parse(input);
  const rows = response.data.flatMap((row) => {
    const parsed = sportFixtureSchema.safeParse(row);
    if (!parsed.success) return [];
    const f = parsed.data;
    if (f.status !== "LIVE" && !(f.status === "Scheduled" && Date.parse(f.kickoff_utc) > now))
      return [];
    return [f];
  });
  return [...new Map(rows.map((row) => [row.id, row])).values()].sort(
    (a, b) =>
      Number(b.status === "LIVE") - Number(a.status === "LIVE") ||
      Date.parse(a.kickoff_utc) - Date.parse(b.kickoff_utc),
  );
}

export function sportCalendarDates(now = Date.now()): string[] {
  // SportAPI's fixture calendar uses CET/CEST, not Tanzania dates.
  const format = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return [format.format(new Date(now)), format.format(new Date(now + 86400000))];
}
