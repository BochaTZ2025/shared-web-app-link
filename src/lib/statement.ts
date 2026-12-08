export type StatementRow = {
  id: string;
  type: string;
  status: string;
  amount: number;
  created_at: string;
  reference: string;
  provider: string | null;
  balance_after: number | null;
  note?: string | null;
  withdrawal_status?: string | undefined;
};
export const transactionNames: Record<string, string> = {
  deposit: "Amana",
  withdrawal: "Kutoa pesa",
  bet_stake: "Dau",
  bet_win: "Ushindi",
  bet_refund: "Dau limerudishwa",
  adjustment: "Marekebisho",
  bonus: "Bonasi",
};
export function statementDate(value: string) {
  return new Date(value).toLocaleString("en-GB", {
    timeZone: "Africa/Dar_es_Salaam",
    dateStyle: "medium",
    timeStyle: "short",
  });
}
export function filterStatement(
  rows: StatementRow[],
  filters: { type: string; status: string; from: string; to: string; search: string },
) {
  return rows.filter((row) => {
    const date = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Dar_es_Salaam",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(row.created_at));
    return (
      (!filters.type || row.type === filters.type) &&
      (!filters.status || row.status === filters.status) &&
      (!filters.from || date >= filters.from) &&
      (!filters.to || date <= filters.to) &&
      (!filters.search ||
        `${row.reference} ${row.provider ?? ""}`
          .toLowerCase()
          .includes(filters.search.toLowerCase()))
    );
  });
}
export function statementCsv(rows: StatementRow[], currency = "TZS") {
  const cell = (value: unknown) => {
    const text = String(value ?? "");
    return `"${/^[=+@\-]/.test(text) ? "'" : ""}${text.replaceAll('"', '""')}"`;
  };
  return [
    [
      "Tarehe (Tanzania)",
      "Muamala",
      `Kiasi ${currency}`,
      "Hali",
      "Kumbukumbu",
      "Huduma",
      `Salio baada ${currency}`,
    ],
    ...rows.map((row) => [
      new Date(row.created_at).toLocaleString("en-GB", { timeZone: "Africa/Dar_es_Salaam" }),
      transactionNames[row.type] ?? row.type,
      row.amount,
      row.status,
      row.reference,
      row.provider,
      row.balance_after,
    ]),
  ]
    .map((row) => row.map(cell).join(","))
    .join("\r\n");
}
