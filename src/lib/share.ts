export const SHARE_ORIGIN = "https://winpari.live";

export function agentReferralUrl(code: string) {
  return `${SHARE_ORIGIN}/auth?mode=register&promo=${encodeURIComponent(code)}`;
}

export function bookingShareUrl(code: string) {
  return `${SHARE_ORIGIN}/betslip?code=${encodeURIComponent(code)}`;
}

export function winningShareUrl(token: string) {
  return `${SHARE_ORIGIN}/share/${encodeURIComponent(token)}`;
}

export async function shareText(
  text: string,
  url?: string,
): Promise<"shared" | "copied" | "cancelled"> {
  if (navigator.share) {
    try {
      await navigator.share({ title: "WinPari", text, ...(url ? { url } : {}) });
      return "shared";
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return "cancelled";
    }
  }
  const content = url ? `${text}\n${url}` : text;
  try {
    await navigator.clipboard.writeText(content);
  } catch {
    const field = document.createElement("textarea");
    field.value = content;
    field.setAttribute("readonly", "");
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.appendChild(field);
    field.select();
    const copied = document.execCommand("copy");
    field.remove();
    if (!copied) throw new Error("Copy unavailable");
  }
  return "copied";
}
