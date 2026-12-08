import { SONICPESA_API, sonicData } from "./sonicpesa";

export async function sonicRequest(path: string, body?: Record<string, unknown>, payout = false) {
  const key = process.env["SONICPESA_API_KEY"];
  const secret = process.env["SONICPESA_API_SECRET"];
  if (!key || (payout && !secret)) throw new Error("Funguo za SonicPesa hazijawekwa");
  const headers: Record<string, string> = {
    "X-API-KEY": key,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (payout && secret) headers["X-API-SECRET"] = secret;
  const res = await fetch(`${SONICPESA_API}${path}`, {
    method: body ? "POST" : "GET",
    headers,
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok)
    throw new Error("SonicPesa haijathibitisha ombi. Kagua hali kabla ya kujaribu tena.");
  return sonicData(await res.json());
}
