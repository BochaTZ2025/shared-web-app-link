import { describe, expect, it } from "vitest";
import { agentPeriodEarnings } from "@/lib/agent-earnings";

const now = new Date("2026-11-04T08:28:00Z");
describe("agent period earnings", () => {
  it("shows today's first-deposit commission of 1750 at Tanzania midnight", () => {
    expect(
      agentPeriodEarnings(
        [{ amount: 1750, status: "pending", created_at: "2026-11-03T21:00:00Z" }],
        now,
      ).today,
    ).toBe(1750);
    expect(
      agentPeriodEarnings(
        [{ amount: 1750, status: "pending", created_at: "2026-11-03T20:59:59Z" }],
        now,
      ).today,
    ).toBe(0);
  });
  it("sums this week starting Monday in Tanzania", () => {
    const rows = ["2026-11-01T20:59:59Z", "2026-11-01T21:00:00Z", "2026-11-04T08:00:00Z"].map(
      (created_at) => ({ amount: 1750, status: "approved", created_at }),
    );
    expect(agentPeriodEarnings(rows, now).week).toBe(3500);
  });
  it("sums this month starting at Tanzania midnight on the first", () => {
    const rows = ["2026-10-31T20:59:59Z", "2026-10-31T21:00:00Z", "2026-11-04T08:00:00Z"].map(
      (created_at) => ({ amount: "1750", status: "paid", created_at }),
    );
    expect(agentPeriodEarnings(rows, now).month).toBe(3500);
  });
  it("excludes rejected and future commissions", () => {
    expect(
      agentPeriodEarnings(
        [
          { amount: 1750, status: "rejected", created_at: "2026-11-04T07:00:00Z" },
          { amount: 1750, status: "pending", created_at: "2026-11-04T09:00:00Z" },
        ],
        now,
      ),
    ).toEqual({ today: 0, week: 0, month: 0 });
  });
  it("keeps the current week's earnings when the week crosses a month", () => {
    expect(
      agentPeriodEarnings(
        [{ amount: 1750, status: "pending", created_at: "2026-10-30T08:00:00Z" }],
        new Date("2026-11-01T08:00:00Z"),
      ),
    ).toEqual({ today: 0, week: 1750, month: 0 });
  });
});
