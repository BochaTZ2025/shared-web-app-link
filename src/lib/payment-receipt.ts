export function isDemoPayment(note?: string | null) {
  return /^DEMO\b/i.test(note?.trim() ?? "");
}
export function paymentState(status: string, withdrawalStatus?: string, note?: string | null) {
  if (status === "successful" && /^Withdraw successful\b/i.test(note?.trim() ?? ""))
    return { label: "Withdraw successful", complete: true, agent: true };
  if (status === "successful" && isDemoPayment(note))
    return { label: "Ametoa hela (DEMO)", complete: true, demo: true };
  if (status === "successful") return { label: "Malipo yamekamilika", complete: true };
  if (status === "reversed" || withdrawalStatus === "rejected")
    return { label: "Pesa zimerudishwa", complete: false };
  if (status === "failed" || withdrawalStatus === "failed")
    return { label: "Malipo hayajakamilika", complete: false };
  if (withdrawalStatus === "approved" || withdrawalStatus === "processing")
    return { label: "Imeidhinishwa · malipo yanashughulikiwa", complete: false };
  return { label: withdrawalStatus ? "Inakaguliwa" : "Malipo yanashughulikiwa", complete: false };
}
