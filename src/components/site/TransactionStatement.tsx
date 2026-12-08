import { useState, type ReactNode } from "react";
import { ArrowDownLeft, ArrowUpRight, Download, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/site/StatusBadge";
import { money } from "@/lib/format";
import {
  filterStatement,
  statementCsv,
  statementDate,
  transactionNames,
  type StatementRow,
} from "@/lib/statement";
import { Link } from "@tanstack/react-router";
import { paymentState } from "@/lib/payment-receipt";

export function TransactionStatement({
  rows,
  loading,
  error,
  action,
  paymentTabs = false,
  currency = "TZS",
}: {
  rows: StatementRow[];
  loading?: boolean;
  error?: string | undefined;
  action?: (row: StatementRow) => ReactNode;
  paymentTabs?: boolean;
  currency?: string;
}) {
  const [filters, setFilters] = useState({ type: "", status: "", from: "", to: "", search: "" });
  const shown = filterStatement(rows, filters);
  const exportRows = () => {
    const url = URL.createObjectURL(
      new Blob(["\uFEFF", statementCsv(shown, currency)], { type: "text/csv;charset=utf-8;" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "winpari-statement.csv";
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <section className="space-y-4 border-t pt-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold">Taarifa ya Miamala</h2>
          <p className="text-xs text-muted-foreground">
            {shown.length} kati ya {rows.length} miamala ya karibuni
          </p>
        </div>
        <Button size="sm" variant="outline" disabled={!shown.length} onClick={exportRows}>
          <Download className="size-4" />
          CSV
        </Button>
      </div>
      {paymentTabs && (
        <nav aria-label="List za malipo" className="grid grid-cols-3 border-b">
          {[
            ["", "Yote"],
            ["deposit", "Deposit"],
            ["withdrawal", "Withdraw"],
          ].map(([value, label]) => (
            <Button
              key={value}
              variant="ghost"
              aria-pressed={filters.type === value}
              onClick={() => setFilters({ ...filters, type: value ?? "" })}
              className={`h-11 rounded-none border-b-2 text-sm font-bold ${filters.type === value ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}
            >
              {label}
            </Button>
          ))}
        </nav>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <select
          aria-label="Aina ya muamala"
          className="h-10 min-w-0 rounded-md border bg-card px-2 text-sm"
          value={filters.type}
          onChange={(e) => setFilters({ ...filters, type: e.target.value })}
        >
          <option value="">Miamala yote</option>
          {Object.entries(transactionNames).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="Hali ya muamala"
          className="h-10 min-w-0 rounded-md border bg-card px-2 text-sm"
          value={filters.status}
          onChange={(e) => setFilters({ ...filters, status: e.target.value })}
        >
          <option value="">Hali zote</option>
          <option value="successful">Imefanikiwa</option>
          <option value="pending">Inashughulikiwa</option>
          <option value="failed">Imeshindikana</option>
          <option value="reversed">Imerudishwa</option>
        </select>
        <Input
          aria-label="Kuanzia tarehe"
          type="date"
          value={filters.from}
          onChange={(e) => setFilters({ ...filters, from: e.target.value })}
        />
        <Input
          aria-label="Mpaka tarehe"
          type="date"
          value={filters.to}
          onChange={(e) => setFilters({ ...filters, to: e.target.value })}
        />
      </div>
      <div className="relative">
        <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
        <Input
          aria-label="Tafuta kumbukumbu"
          placeholder="Tafuta kumbukumbu au huduma"
          className="pl-9"
          value={filters.search}
          onChange={(e) => setFilters({ ...filters, search: e.target.value })}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="divide-y border-y bg-card">
        {shown.map((row) => (
          <div key={row.id} className="grid grid-cols-[36px_minmax(0,1fr)] gap-3 px-3 py-4">
            <span
              className={`grid size-9 place-items-center rounded-md ${row.amount < 0 ? "bg-muted text-muted-foreground" : "bg-secondary text-primary"}`}
            >
              {row.amount < 0 ? (
                <ArrowUpRight className="size-4" />
              ) : (
                <ArrowDownLeft className="size-4" />
              )}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-start justify-between gap-1">
                <b className="text-sm">{transactionNames[row.type] ?? row.type}</b>
                <b
                  className={`text-sm tabular-nums ${row.amount < 0 ? "text-foreground" : "text-primary"}`}
                >
                  {row.amount > 0 ? "+" : ""}
                  {money(row.amount, currency)}
                </b>
              </div>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-1">
                <span className="text-xs text-muted-foreground">
                  {statementDate(row.created_at)}
                </span>
                {["deposit", "withdrawal"].includes(row.type) ? (
                  <span
                    className={`text-xs font-semibold ${row.status === "failed" ? "text-destructive" : row.status === "successful" ? "text-primary" : "text-muted-foreground"}`}
                  >
                    {paymentState(row.status, row.withdrawal_status, row.note).label}
                  </span>
                ) : (
                  <StatusBadge status={row.status} />
                )}
              </div>
              <details className="mt-2 text-xs text-muted-foreground">
                <summary className="cursor-pointer">
                  Kumbukumbu · {row.provider ?? "WALLET"}
                </summary>
                <p className="mt-1 break-all">{row.reference}</p>
                {row.balance_after !== null && (
                  <p className="mt-1">Salio baada: {money(row.balance_after, currency)}</p>
                )}
              </details>
              {action?.(row)}
              {["deposit", "withdrawal"].includes(row.type) && (
                <Button asChild size="sm" variant="outline" className="mt-2">
                  <Link to="/payment/$transactionId" params={{ transactionId: row.id }}>
                    <Download className="size-3.5" />
                    {row.status === "successful" ? "Toa risiti" : "Toa list ya malipo"}
                  </Link>
                </Button>
              )}
            </div>
          </div>
        ))}
        {!shown.length && (
          <p className="p-6 text-center text-sm text-muted-foreground">
            {loading ? "Inapakia miamala…" : "Hakuna miamala iliyopatikana."}
          </p>
        )}
      </div>
    </section>
  );
}
