import { describe, expect, it } from "vitest";
import { aviatorDemoFrame } from "@/lib/aviator-demo";

describe("isolated Aviator robot demonstration", () => {
  it("has no payouts before robot cashout thresholds", () => {
    expect(
      aviatorDemoFrame(0).rows.every((row) => row.status === "flying" && row.payout === 0),
    ).toBe(true);
  });
  it("calculates example payouts only for robots that cash out", () => {
    const frame = aviatorDemoFrame(2);
    expect(frame.rows[0]).toMatchObject({ status: "cashed", payout: 1240 });
    expect(frame.rows[1]).toMatchObject({ status: "flying", payout: 0 });
  });
  it("loses uncashed examples and starts the next demo without carrying payouts", () => {
    expect(aviatorDemoFrame(15).rows[4]).toMatchObject({ status: "crashed", payout: 0 });
    expect(aviatorDemoFrame(20)).toEqual(aviatorDemoFrame(0));
  });
});
