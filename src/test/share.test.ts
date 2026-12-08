import { describe, expect, it, vi } from "vitest";
import { shareText, winningShareUrl, bookingShareUrl, agentReferralUrl } from "@/lib/share";

describe("receipt sharing", () => {
  it("preserves the agent code in a WinPari registration link", () => {
    expect(agentReferralUrl("AGENT20")).toBe(
      "https://winpari.live/auth?mode=register&promo=AGENT20",
    );
  });
  it("shares a receipt link on the published site, not the preview", () => {
    expect(winningShareUrl("a102b680-e9ac-4c21-b2cc-1d3549a2be43")).toBe(
      "https://winpari.live/share/a102b680-e9ac-4c21-b2cc-1d3549a2be43",
    );
  });
  it("opens a booking code on WinPari without mixing it with winning receipt tokens", () => {
    expect(bookingShareUrl("ABC1234")).toBe("https://winpari.live/betslip?code=ABC1234");
  });
  it("includes the booking code in native sharing", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { share });
    expect(await shareText("WinPari — Code ya mkeka: ABC1234")).toBe("shared");
    expect(share).toHaveBeenCalledWith(
      expect.objectContaining({ text: expect.stringContaining("ABC1234") }),
    );
    vi.unstubAllGlobals();
  });
  it("copies the winning receipt link when sharing is unavailable", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    expect(
      await shareText("Ushindi", "https://steady-start-companion.lovable.app/share/token"),
    ).toBe("copied");
    expect(writeText).toHaveBeenCalledWith(
      "Ushindi\nhttps://steady-start-companion.lovable.app/share/token",
    );
    vi.unstubAllGlobals();
  });
});
