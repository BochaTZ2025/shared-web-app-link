import type { Market } from "./matches";

export function suppliedMarkets(markets: Market[]): Market[] {
  return markets
    .map((market) => ({
      ...market,
      odds: market.odds.filter(
        (odd) => Number.isFinite(Number(odd.price)) && Number(odd.price) > 1,
      ),
    }))
    .filter((market) => market.odds.length > 0);
}

export function marketGroup(name: string): string {
  if (/half|halftime|ht\/|1st|2nd|kipindi/i.test(name)) return "Vipindi";
  if (/goal|total|over|under|btts|score|mabao/i.test(name)) return "Mabao";
  if (/handicap|asian/i.test(name)) return "Handicap";
  return "Matokeo";
}

export function previewMarkets(markets: Market[], preferred = "1X2", boosted = false): Market[] {
  const sorted = [...suppliedMarkets(markets)].sort(
    (a, b) =>
      Number(b.name === preferred) - Number(a.name === preferred) ||
      (boosted ? Number(/1UP|2UP/i.test(b.name)) - Number(/1UP|2UP/i.test(a.name)) : 0) ||
      a.sort - b.sort,
  );
  return sorted.slice(0, 3);
}
