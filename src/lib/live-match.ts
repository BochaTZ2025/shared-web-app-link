import { z } from "zod";

const whole = z
  .string()
  .trim()
  .regex(/^\d+$/, "Weka namba kamili isiyo hasi")
  .transform(Number)
  .refine(Number.isSafeInteger, "Namba ni kubwa sana");
export const liveScoreSchema = z.object({ home_score: whole, away_score: whole, minute: whole });

export function liveMatchPatch(
  input: { home_score: string; away_score: string; minute: string },
  goLive: boolean,
) {
  const score = liveScoreSchema.parse(input);
  return goLive ? { ...score, status: "live" as const, published: true } : score;
}
