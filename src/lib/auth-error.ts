/** Email delivery quotas are project-wide, not repeated attempts by this user. */
export function isEmailDeliveryLimit(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const details = error as { code?: string; message?: string };
  return (
    details.code === "over_email_send_rate_limit" ||
    /email.*rate limit/i.test(details.message ?? "")
  );
}

/** Keep service failures distinct from incorrect phone/PIN credentials. */
export function authErrorMessage(error: unknown): string {
  const details =
    error && typeof error === "object"
      ? (error as { status?: number; code?: string; message?: string })
      : {};
  const message = details.message ?? "";
  if (
    (details.status ?? 0) >= 500 ||
    /timeout|deadline|context canceled|fetch|network/i.test(message)
  ) {
    return "Huduma ya akaunti haipatikani kwa sasa. Subiri kidogo kisha ujaribu tena.";
  }
  if (isEmailDeliveryLimit(error)) {
    return "Usajili umesimama kwa sababu huduma imefikia kikomo cha kutuma barua za uthibitisho. Msimamizi anahitaji kuzima uthibitisho wa barua kwa akaunti za simu; si kosa la namba au PIN yako.";
  }
  if (details.status === 429 || /rate.limit|too many/i.test(message)) {
    return "Umejaribu mara nyingi. Subiri kidogo kabla ya kujaribu tena.";
  }
  if (details.code === "invalid_credentials") return "Namba ya simu au PIN si sahihi.";
  if (/already|registered/i.test(message))
    return "Namba hii tayari imesajiliwa. Ingia kwa PIN yako.";
  return message || "Imeshindikana kufungua akaunti. Jaribu tena.";
}
