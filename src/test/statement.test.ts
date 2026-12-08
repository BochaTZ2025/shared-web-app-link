import { expect, it } from "vitest";
import { filterStatement, statementCsv, type StatementRow } from "@/lib/statement";
const row: StatementRow = {
  id: "1",
  type: "deposit",
  status: "successful",
  amount: 35000,
  created_at: "2026-11-03T22:00:00Z",
  reference: "=formula",
  provider: "SONICPESA",
  balance_after: 35000,
};
it("uses Tanzania dates for statement boundaries", () => {
  expect(
    filterStatement([row], {
      type: "deposit",
      status: "successful",
      from: "2026-11-04",
      to: "2026-11-04",
      search: "",
    }),
  ).toEqual([row]);
  expect(
    filterStatement([row], { type: "", status: "", from: "", to: "2026-11-03", search: "" }),
  ).toEqual([]);
});
it("exports only supplied rows and neutralizes spreadsheet formulas", () => {
  const csv = statementCsv([row]);
  expect(csv).toContain("35000");
  expect(csv).toContain("'=formula");
  expect(statementCsv([])).not.toContain("SONICPESA");
});
it("labels Uganda statement exports in UGX instead of TZS", () => {
  const csv = statementCsv([row], "UGX");
  expect(csv).toContain("Kiasi UGX");
  expect(csv).toContain("Salio baada UGX");
  expect(csv).not.toContain("Kiasi TZS");
});
