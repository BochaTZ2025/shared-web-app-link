import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Selection = {
  oddId: string;
  matchId: string;
  matchLabel: string;
  marketName: string;
  label: string;
  price: number;
};

type Slip = {
  selections: Selection[];
  toggle: (s: Selection) => void;
  remove: (oddId: string) => void;
  clear: () => void;
  replaceAll: (s: Selection[]) => void;
  updatePrices: (prices: Record<string, number>) => void;
  has: (oddId: string) => boolean;
  totalOdds: number;
  stake: string;
  setStake: (v: string) => void;
  acceptOdds: boolean;
  setAcceptOdds: (v: boolean) => void;
};

const SlipContext = createContext<Slip | null>(null);
const KEY = "kalibet-slip-v2";

export function BetSlipProvider({ children }: { children: ReactNode }) {
  const [selections, setSelections] = useState<Selection[]>([]);
  const [stake, setStake] = useState("1000");
  const [acceptOdds, setAcceptOdds] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const v = JSON.parse(raw);
        if (Array.isArray(v.selections)) setSelections(v.selections);
        if (typeof v.stake === "string") setStake(v.stake);
        if (typeof v.acceptOdds === "boolean") setAcceptOdds(v.acceptOdds);
      }
    } catch {
      /* ignore */
    }
    setReady(true);
  }, []);
  useEffect(() => {
    if (ready) localStorage.setItem(KEY, JSON.stringify({ selections, stake, acceptOdds }));
  }, [selections, stake, acceptOdds, ready]);

  const toggle = (s: Selection) =>
    setSelections((cur) => {
      if (cur.some((c) => c.oddId === s.oddId)) return cur.filter((c) => c.oddId !== s.oddId);
      return [...cur.filter((c) => c.matchId !== s.matchId), s].slice(0, 20);
    });

  return (
    <SlipContext.Provider
      value={{
        selections,
        toggle,
        remove: (id) => setSelections((c) => c.filter((x) => x.oddId !== id)),
        clear: () => setSelections([]),
        replaceAll: (s) => setSelections(s.slice(0, 20)),
        updatePrices: (p) =>
          setSelections((c) =>
            c.map((x) => (p[x.oddId] != null ? { ...x, price: p[x.oddId] as number } : x)),
          ),
        has: (id) => selections.some((x) => x.oddId === id),
        totalOdds: selections.reduce((acc, s) => acc * s.price, 1),
        stake,
        setStake,
        acceptOdds,
        setAcceptOdds,
      }}
    >
      {children}
    </SlipContext.Provider>
  );
}

export function useBetSlip() {
  const ctx = useContext(SlipContext);
  if (!ctx) throw new Error("useBetSlip must be used inside BetSlipProvider");
  return ctx;
}
