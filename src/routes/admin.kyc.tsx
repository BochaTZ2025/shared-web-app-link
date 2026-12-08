import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Check, ChevronLeft, ChevronRight, Eye, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { listAdminKyc, getKycPreview, reviewKyc } from "@/lib/kyc.functions";
import { KYC_DOCUMENT_LABELS, type KycStatus as Status } from "@/lib/kyc";
import { KycStatus } from "@/components/site/KycStatus";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { dateTime, errMsg } from "@/lib/format";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/admin/kyc")({
  ssr: false,
  head: () => seo("KYC Management", "Kagua nyaraka na simamia uthibitisho wa akaunti za WinPari."),
  component: AdminKyc,
});
function AdminKyc() {
  const { isAdmin } = useAuth();
  return isAdmin ? <Management /> : <p>Admin pekee anaweza kukagua KYC.</p>;
}
type Application = Awaited<ReturnType<typeof listAdminKyc>>["applications"][number];
function Management() {
  const list = useServerFn(listAdminKyc);
  const preview = useServerFn(getKycPreview);
  const review = useServerFn(reviewKyc);
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Application | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const query = useQuery({
    queryKey: ["admin-kyc", search, status, page],
    queryFn: () => list({ data: { search, status, page } }),
    refetchInterval: 5000,
  });
  const images = useQuery({
    queryKey: ["kyc-preview", selected?.id],
    queryFn: () => {
      if (!selected) throw new Error("Chagua ombi");
      return preview({ data: { applicationId: selected.id } });
    },
    enabled: !!selected,
    staleTime: 0,
    gcTime: 0,
    refetchInterval: 90000,
  });
  const decide = async (approve: boolean) => {
    if (!selected || busy) return;
    setBusy(true);
    try {
      await review({ data: { applicationId: selected.id, approve, reason } });
      await qc.invalidateQueries({ queryKey: ["admin-kyc"] });
      await qc.invalidateQueries({ queryKey: ["kyc"] });
      setSelected(null);
      toast.success(approve ? "KYC imethibitishwa." : "KYC imekataliwa; sababu imehifadhiwa.");
    } catch (error) {
      toast.error(errMsg(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <ShieldCheck className="size-8 text-success" />
        <div>
          <h1 className="text-3xl font-bold">KYC Management</h1>
          <p className="text-sm text-muted-foreground">
            Akaunti zilizofunguliwa baada ya deposit iliyothibitishwa.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        <Input
          aria-label="Tafuta mtumiaji wa KYC"
          className="min-w-48 flex-1"
          placeholder="Tafuta jina, email au simu"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(0);
          }}
        />
        <select
          aria-label="Hali ya KYC"
          className="h-10 rounded-md border bg-card px-3"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(0);
          }}
        >
          <option value="all">Hali zote</option>
          <option value="not_verified">NOT VERIFIED</option>
          <option value="pending">PENDING</option>
          <option value="verified">VERIFIED</option>
          <option value="rejected">REJECTED</option>
        </select>
      </div>
      {query.isLoading && <p>Inapakia maombi…</p>}
      {query.error && (
        <p role="alert" className="text-destructive">
          {errMsg(query.error)}
        </p>
      )}
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-left text-sm">
          <thead className="bg-muted">
            <tr>
              {["Mtumiaji", "Kitambulisho", "Hali", "Tarehe", ""].map((label, i) => (
                <th key={i} className="p-3">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {query.data?.accounts.map((account) => {
              const applications = query.data.applications.filter(
                (a) => a.user_id === account.user_id,
              );
              const application = applications[0];
              return (
                <tr key={account.user_id}>
                  <td className="p-3">
                    <p className="font-semibold">{account.profiles.full_name || "—"}</p>
                    <p>{account.profiles.phone}</p>
                    <p className="break-all text-xs text-muted-foreground">
                      {account.profiles.email}
                    </p>
                  </td>
                  <td className="p-3">
                    {application ? (
                      <>
                        <p>{KYC_DOCUMENT_LABELS[application.document_type]}</p>
                        <p className="break-all font-mono">{application.document_number}</p>
                      </>
                    ) : (
                      "Nyaraka hazijatumwa"
                    )}
                  </td>
                  <td className="p-3">
                    <KycStatus status={account.kyc_status as Status} />
                  </td>
                  <td className="whitespace-nowrap p-3">
                    {dateTime(application?.submitted_at ?? account.unlocked_at)}
                  </td>
                  <td className="p-3">
                    {applications.map((a) => (
                      <Button
                        key={a.id}
                        size="sm"
                        variant="outline"
                        className="mb-2 flex"
                        onClick={() => {
                          setSelected(a);
                          setReason("");
                        }}
                      >
                        <Eye /> {a.id === application?.id ? "Kagua" : "Historia"}
                      </Button>
                    ))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {query.data?.accounts.length === 0 && (
          <p className="p-6 text-center text-muted-foreground">
            Hakuna akaunti katika chaguo hili.
          </p>
        )}
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-muted-foreground">
          {query.data?.count ?? 0} akaunti · Ukurasa {page + 1}
        </span>
        <div className="flex gap-2">
          <Button
            size="icon"
            variant="outline"
            aria-label="Ukurasa uliopita"
            disabled={page === 0}
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft />
          </Button>
          <Button
            size="icon"
            variant="outline"
            aria-label="Ukurasa unaofuata"
            disabled={(page + 1) * 50 >= (query.data?.count ?? 0)}
            onClick={() => setPage(page + 1)}
          >
            <ChevronRight />
          </Button>
        </div>
      </div>
      <Dialog
        open={!!selected}
        onOpenChange={(open) => {
          if (!open && !busy) setSelected(null);
        }}
      >
        <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Ukaguzi wa Kitambulisho</DialogTitle>
          </DialogHeader>
          {selected && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold">{KYC_DOCUMENT_LABELS[selected.document_type]}</p>
                  <p className="break-all font-mono">{selected.document_number}</p>
                </div>
                <KycStatus status={selected.status as Status} />
              </div>
              <p className="text-xs text-muted-foreground">
                Zimetumwa: {dateTime(selected.submitted_at)}
                {selected.reviewed_at && ` · Zimekaguliwa: ${dateTime(selected.reviewed_at)}`}
              </p>
              {images.isLoading && <p>Inafungua picha salama…</p>}
              {images.error && (
                <p role="alert" className="text-destructive">
                  {errMsg(images.error)}
                </p>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                {images.data?.front && (
                  <figure>
                    <img
                      src={images.data.front}
                      alt="Mbele ya kitambulisho"
                      className="aspect-[1.4] w-full rounded-md border object-contain"
                    />
                    <figcaption className="mt-1 text-xs text-muted-foreground">
                      {selected.document_type === "passport" ? "Ukurasa wa pasipoti" : "Mbele"}
                    </figcaption>
                  </figure>
                )}
                {images.data?.back && (
                  <figure>
                    <img
                      src={images.data.back}
                      alt="Nyuma ya kitambulisho"
                      className="aspect-[1.4] w-full rounded-md border object-contain"
                    />
                    <figcaption className="mt-1 text-xs text-muted-foreground">Nyuma</figcaption>
                  </figure>
                )}
              </div>
              {selected.rejection_reason && (
                <p className="break-words text-destructive">Sababu: {selected.rejection_reason}</p>
              )}
              {selected.status === "pending" && (
                <>
                  <label className="text-sm">
                    Sababu ya kukataa
                    <Input
                      value={reason}
                      maxLength={1000}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Inahitajika ukikataa ombi"
                    />
                  </label>
                  <div className="flex flex-wrap gap-3">
                    <Button disabled={busy || !images.data} onClick={() => decide(true)}>
                      <Check /> APPROVE
                    </Button>
                    <Button
                      variant="destructive"
                      disabled={busy || reason.trim().length < 3 || !images.data}
                      onClick={() => decide(false)}
                    >
                      <X /> REJECT
                    </Button>
                  </div>
                </>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
