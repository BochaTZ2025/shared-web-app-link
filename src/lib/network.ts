/** Tanzanian mobile networks, detected from the number prefix. `provider` matches the wallet's payment provider names. */
export type Network = {
  id: "voda" | "yas" | "airtel" | "halotel";
  name: string;
  provider: "M-Pesa" | "Tigo Pesa" | "Airtel Money" | "HaloPesa";
  wallet: string;
};

const NETWORKS: Record<Network["id"], Network> = {
  voda: { id: "voda", name: "Vodacom", provider: "M-Pesa", wallet: "M-Pesa" },
  yas: { id: "yas", name: "Yas", provider: "Tigo Pesa", wallet: "Mixx by Yas" },
  airtel: { id: "airtel", name: "Airtel", provider: "Airtel Money", wallet: "Airtel Money" },
  halotel: { id: "halotel", name: "Halotel", provider: "HaloPesa", wallet: "HaloPesa" },
};

const PREFIXES: Record<string, Network["id"]> = {
  "72": "voda",
  "74": "voda",
  "75": "voda",
  "76": "voda",
  "79": "voda",
  "65": "yas",
  "67": "yas",
  "70": "yas",
  "71": "yas",
  "77": "yas",
  "66": "airtel",
  "68": "airtel",
  "69": "airtel",
  "78": "airtel",
  "61": "halotel",
  "62": "halotel",
};

/** Returns the network for a Tanzanian number (07…, 06…, 255…, +255…), or null when unknown. */
export function detectNetwork(input: string): Network | null {
  const d = input.replace(/\D/g, "");
  const local = d.startsWith("255") ? d.slice(3) : d.startsWith("0") ? d.slice(1) : d;
  const id = PREFIXES[local.slice(0, 2)];
  return id ? NETWORKS[id] : null;
}

/** Formats as 07XX XXX XXX while typing; keeps at most 10 digits. */
export function formatLocalPhone(input: string): string {
  let d = input.replace(/\D/g, "");
  if (d.startsWith("255")) d = "0" + d.slice(3);
  d = d.slice(0, 10);
  return [d.slice(0, 4), d.slice(4, 7), d.slice(7)].filter(Boolean).join(" ");
}
