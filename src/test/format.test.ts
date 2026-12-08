import { afterEach, describe, expect, it, vi } from "vitest";
import { kickoff, ticketTime } from "@/lib/format";

describe("Tanzania kickoff times", () => {
  afterEach(() => vi.useRealTimers());
  it("shows 19:45 EAT for the imported 16:45 UTC fixture", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-21T03:51:00Z"));
    expect(kickoff("2026-10-21T16:45:00Z")).toBe("Today 19:45 EAT");
  });
  it("uses the Tanzanian date across UTC midnight", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-21T22:30:00Z"));
    expect(kickoff("2026-10-22T00:00:00Z")).toBe("Today 03:00 EAT");
  });
});

describe("ticket placement time", () => {
  it("displays the stored placement instant in Tanzania time including seconds", () => {
    expect(ticketTime("2026-11-04T09:17:34Z")).toBe("04/11/2026, 12:17:34 EAT");
  });
  it("uses the correct Tanzania date after UTC evening", () => {
    expect(ticketTime("2026-11-04T22:10:05Z")).toBe("05/11/2026, 01:10:05 EAT");
  });
});
