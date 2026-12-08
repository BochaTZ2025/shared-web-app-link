import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { CheckCircle2, Clock3, Download, XCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { RequireAuth } from "@/components/site/RequireAuth";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { money, errMsg, ticketTime } from "@/lib/format";
import { isDemoPayment, paymentState } from "@/lib/payment-receipt";
import { downloadReceiptImage } from "@/lib/download-image";
import { seo } from "@/lib/seo";
import { currencyForCountry } from "@/lib/countries";

export const Route = createFileRoute("/payment/$transactionId")({
  ssr: false,
  head: () => seo("Risiti ya malipo", "WinPari: taarifa binafsi ya amana au malipo ya kutoa pesa."),
  component: () => (
    <RequireAuth>
      <PaymentReceipt />
    </RequireAuth>
  ),
});
function PaymentReceipt() {
  const receipt = useRef<HTMLElement>(null);
  const [saving, setSaving] = useState(false);
  const { transactionId } = Route.useParams();
  const { user } = useAuth();
  const q = useQuery({
    queryKey: ["payment-receipt", transactionId, user?.id],
    enabled: !!user,
    refetchInterval: 5000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("transactions")
        .select(
          "id,user_id,type,status,amount,created_at,updated_at,reference,provider,phone,balance_after,note",
        )
        .eq("id", transactionId)
        .in("type", ["deposit", "withdrawal"])
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("Risiti haipatikani au huna ruhusa.");
      const { data: withdrawal, error: withdrawalError } = await supabase
        .from("withdrawals")
        .select("status,reviewed_at,payout_reference")
        .eq("transaction_id", transactionId)
        .maybeSingle();
      if (withdrawalError) throw withdrawalError;
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("country")
        .eq("id", data.user_id)
        .single();
      if (profileError) throw profileError;
      return { ...data, withdrawal, currency: currencyForCountry(profile.country) };
    },
  });
  if (q.error)
    return (
      <p role="alert" className="p-5 text-destructive">
        {errMsg(q.error)}
      </p>
    );
  if (!q.data) return <p className="p-5">Inapakia risiti…</p>;
  const row = q.data,
    state = paymentState(row.status, row.withdrawal?.status, row.note),
    demo = isDemoPayment(row.note);
  const failed = row.status === "failed" || row.withdrawal?.status === "failed";
  const title = row.type === "deposit" ? "DEPOSIT" : "WITHDRAWAL";
  const download = async () => {
    if (!receipt.current) return;
    setSaving(true);
    try {
      await downloadReceiptImage(receipt.current, `WinPari-BET-${row.type}-${row.reference}.png`);
    } catch {
      toast.error("Imeshindikana kupakua. Jaribu tena.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="mx-auto max-w-lg space-y-3">
      <section
        ref={receipt}
        aria-label="Risiti ya WinPari"
        className="overflow-hidden rounded-lg border bg-card"
      >
        <div className="bg-nav p-5 text-nav-foreground">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-display text-3xl font-bold italic">
              WinPari <span className="text-gold">BET</span>
            </p>
            <h1 className="text-xs font-bold">
              {title} {state.complete ? "RECEIPT" : "RECORD"}
            </h1>
          </div>
          <div className="mt-5 flex items-center gap-3">
            {state.complete ? (
              <CheckCircle2 className="size-12 shrink-0 text-primary" />
            ) : failed ? (
              <XCircle className="size-12 shrink-0 text-destructive" />
            ) : (
              <Clock3 className="size-12 shrink-0 text-gold" />
            )}
            <p role="status" className="text-xl font-bold">
              {state.label}
            </p>
          </div>
        </div>
        <div className="p-5">
          <p className="text-center text-xs font-bold uppercase text-muted-foreground">
            {row.type === "deposit" ? "Kiasi cha deposit" : "Kiasi cha withdraw"}
          </p>
          <p className="mt-2 break-words text-center font-display text-4xl font-extrabold tabular-nums">
            {money(Math.abs(row.amount), row.currency)}
          </p>
          <p
            className={`mx-auto mt-3 w-fit rounded-md border px-4 py-2 text-sm font-extrabold ${state.complete ? "border-primary bg-secondary text-primary" : failed ? "border-destructive text-destructive" : "border-gold text-foreground"}`}
          >
            {state.complete
              ? demo
                ? "DEMO COMPLETED"
                : "COMPLETED"
              : failed
                ? "FAILED"
                : row.status === "reversed"
                  ? "REVERSED"
                  : "PENDING"}
          </p>
          <p className="my-4 text-center text-xs font-semibold">{ticketTime(row.created_at)}</p>
          <dl className="border-t text-sm">
            {[
              ["Muamala", row.type === "deposit" ? "Deposit" : "Withdrawal"],
              ["Simu", row.phone ?? "—"],
              ["Huduma", row.provider ?? "—"],
              ["Reference ID", row.reference],
              ["Hali", state.label],
              ["Tarehe na saa", ticketTime(row.created_at)],
              ["Transaction ID", row.id],
              ...(row.withdrawal?.payout_reference
                ? [["Payout reference", row.withdrawal.payout_reference]]
                : []),
            ].map(([label, value]) => (
              <div
                key={label}
                className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-3 border-b py-3"
              >
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="break-all text-right font-bold">{value}</dd>
              </div>
            ))}
          </dl>
          {demo && (
            <p className="mt-4 text-xs font-semibold text-muted-foreground">
              Hii ni risiti ya DEMO. Hakuna pesa halisi iliyotumwa kwa mtandao.
            </p>
          )}
          {!state.complete && (
            <p className="mt-4 text-xs text-muted-foreground">
              {failed
                ? "Muamala huu umeshindikana; hii si uthibitisho wa malipo."
                : "Hii ni taarifa ya ombi, si uthibitisho wa pesa kufika."}
            </p>
          )}
          <p className="mt-5 border-t-2 border-gold pt-4 text-center font-bold italic">
            Asante kwa kutumia WinPari!
          </p>
          <p className="mt-3 text-center text-xs text-muted-foreground">winpari.live</p>
        </div>
      </section>
      <Button className="w-full" disabled={saving} onClick={download}>
        <Download className="size-4" />
        {saving ? "Inaandaa…" : state.complete ? "Pakua risiti PNG" : "Pakua list PNG"}
      </Button>
      <Button asChild variant="outline" className="w-full">
        <Link to="/wallet">Rudi kwenye list za malipo</Link>
      </Button>
    </div>
  );
}
