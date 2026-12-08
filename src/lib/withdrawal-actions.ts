/** Account type does not bypass approval or provider-confirmed settlement. */
export function withdrawalActions(status: string) {
  return {
    approve: ["pending", "investigating", "failed"].includes(status),
    send: status === "approved",
    investigate: status === "pending",
    reject: ["pending", "investigating", "failed", "approved"].includes(status),
  };
}
