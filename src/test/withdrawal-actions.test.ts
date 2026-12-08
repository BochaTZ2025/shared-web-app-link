import { describe, expect, it } from "vitest";
import { withdrawalActions } from "@/lib/withdrawal-actions";

describe("agent withdrawal approval", () => {
  it("requires approval before sending pending or failed withdrawals", () => {
    for (const status of ["pending", "investigating", "failed"]) {
      expect(withdrawalActions(status).approve).toBe(true);
      expect(withdrawalActions(status).send).toBe(false);
    }
    expect(withdrawalActions("approved").send).toBe(true);
    expect(withdrawalActions("approved").approve).toBe(false);
  });
  it("does not send or approve processing or completed withdrawals", () => {
    for (const status of ["processing", "successful", "rejected"]) {
      expect(withdrawalActions(status)).toEqual({
        approve: false,
        send: false,
        investigate: false,
        reject: false,
      });
    }
  });
});
