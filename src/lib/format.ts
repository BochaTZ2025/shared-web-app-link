export function money(v: number | string | null | undefined, currency = "TZS") {
  const n = Number(v ?? 0);
  return `${currency} ${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

export function kickoff(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const tomorrow = new Date(today.getTime() + 86_400_000);
  const timeZone = "Africa/Dar_es_Salaam";
  const day = (date: Date) => date.toLocaleDateString("en-CA", { timeZone });
  const time = d.toLocaleTimeString("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  if (day(d) === day(today)) return `Today ${time} EAT`;
  if (day(d) === day(tomorrow)) return `Tomorrow ${time} EAT`;
  return `${d.toLocaleDateString("en-GB", { timeZone, weekday: "short", day: "2-digit", month: "2-digit" })} ${time} EAT`;
}

export function dateTime(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

export function ticketTime(iso: string | null | undefined) {
  if (!iso) return "—";
  return `${new Date(iso).toLocaleString("en-GB", { timeZone: "Africa/Dar_es_Salaam", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })} EAT`;
}

export function errMsg(e: unknown) {
  if (e && typeof e === "object" && "message" in e)
    return String((e as { message: string }).message);
  return "Something went wrong";
}
