export type FixtureDraft = { match: string; kickoff: string; p1: string; px: string; p2: string };
export type FixtureEntry = {
  home: string;
  away: string;
  kickoff: string;
  p1: number;
  px?: number;
  p2: number;
};

export const emptyFixture = (): FixtureDraft => ({
  match: "",
  kickoff: "",
  p1: "",
  px: "",
  p2: "",
});

export function parseMatchName(value: string) {
  const parts = value
    .trim()
    .split(/\s+(?:vs\.?|v\.?|—|–|-)\s+/i)
    .map((p) => p.trim().replace(/\s+/g, " "));
  const [home, away] = parts;
  if (parts.length !== 2 || !home || !away) throw new Error("Weka timu mbili: Home vs Away.");
  if (home.length > 150 || away.length > 150) throw new Error("Jina la timu ni refu mno.");
  if (home.toLowerCase() === away.toLowerCase()) throw new Error("Timu mbili lazima ziwe tofauti.");
  return { home, away };
}

export function fixtureEntry(draft: FixtureDraft, twoWay: boolean, now = Date.now()): FixtureEntry {
  const teams = parseMatchName(draft.match);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(draft.kickoff))
    throw new Error("Weka tarehe na muda wa kuanza.");
  const date = new Date(`${draft.kickoff}:00+03:00`);
  if (!Number.isFinite(date.getTime()) || date.getTime() <= now)
    throw new Error("Muda wa kuanza lazima uwe ujao (Tanzania).");
  const expected = new Date(date.getTime() + 3 * 60 * 60 * 1000).toISOString().slice(0, 16);
  if (expected !== draft.kickoff) throw new Error("Tarehe si sahihi.");
  const price = (value: string, label: string) => {
    if (
      !/^\d+(?:\.\d{1,2})?$/.test(value.trim()) ||
      Number(value) < 1.01 ||
      Number(value) > 999999.99
    ) {
      throw new Error(`Odds ${label}: weka 1.01 hadi 999999.99, desimali zisizozidi mbili.`);
    }
    return Number(value);
  };
  return {
    ...teams,
    kickoff: date.toISOString(),
    p1: price(draft.p1, "1"),
    ...(!twoWay ? { px: price(draft.px, "X") } : {}),
    p2: price(draft.p2, "2"),
  };
}

export function validateFixtureBatch(rows: FixtureDraft[], twoWay: boolean, now = Date.now()) {
  if (rows.length < 1 || rows.length > 100) throw new Error("Weka mechi 1 hadi 100 kwa pamoja.");
  const seen = new Set<string>();
  return rows.map((row, index) => {
    try {
      const entry = fixtureEntry(row, twoWay, now);
      const key = JSON.stringify([
        entry.home.toLowerCase(),
        entry.away.toLowerCase(),
        entry.kickoff,
      ]);
      if (seen.has(key)) throw new Error("Mechi hii imejirudia katika muda huu.");
      seen.add(key);
      return entry;
    } catch (error) {
      throw new Error(
        `Mechi ${index + 1}: ${error instanceof Error ? error.message : "Taarifa si sahihi."}`,
      );
    }
  });
}
