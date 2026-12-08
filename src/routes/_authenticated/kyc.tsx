import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useId, useState } from "react";
import { ArrowLeft, Check, ImagePlus, LockKeyhole, ShieldCheck, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { KycStatus } from "@/components/site/KycStatus";
import { kycQueryOptions } from "@/lib/kyc-query";
import { submitKyc, uploadKycImage } from "@/lib/kyc.functions";
import { KYC_DOCUMENT_LABELS, validateKycImage, type KycStatus as Status } from "@/lib/kyc";
import { dateTime, errMsg } from "@/lib/format";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/kyc")({
  head: () => ({
    ...seo("KYC Verification", "Uthibitisho salama wa kitambulisho cha akaunti yako ya WinPari."),
    meta: [
      ...seo("KYC Verification", "Uthibitisho salama wa kitambulisho cha akaunti yako ya WinPari.")
        .meta,
      { name: "robots", content: "noindex" },
    ],
  }),
  loader: async ({ context }) => {
    const data = await context.queryClient.ensureQueryData(kycQueryOptions(context.userId));
    if (!data?.kyc_unlocked) throw redirect({ to: "/account" });
  },
  component: KycPage,
});

function DocumentImage({
  label,
  file,
  setFile,
  disabled,
}: {
  label: string;
  file: File | null;
  setFile: (file: File | null) => void;
  disabled: boolean;
}) {
  const id = useId();
  const [preview, setPreview] = useState("");
  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-semibold">
        {label} <span className="text-kyc-lime">*</span>
      </label>
      <div className="relative flex aspect-[1.6] min-h-36 items-center justify-center overflow-hidden rounded-lg border border-dashed border-kyc-border bg-kyc-panel">
        {preview ? (
          <img src={preview} alt={label} className="h-full w-full object-contain" />
        ) : (
          <label
            htmlFor={id}
            className="flex h-full w-full cursor-pointer flex-col items-center justify-center gap-2 p-5 text-center text-kyc-muted"
          >
            <ImagePlus className="size-8 text-kyc-lime" />
            <span className="text-sm">Chagua picha</span>
            <span className="text-xs">JPG, PNG, WebP · hadi 4MB</span>
          </label>
        )}
        {file && (
          <Button
            type="button"
            size="icon"
            variant="secondary"
            className="absolute right-2 top-2"
            aria-label={`Ondoa ${label}`}
            disabled={disabled}
            onClick={() => setFile(null)}
          >
            <X />
          </Button>
        )}
      </div>
      <input
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        disabled={disabled}
        aria-label={label}
        onChange={(e) => {
          const chosen = e.target.files?.[0];
          if (chosen) {
            try {
              validateKycImage(chosen.size, chosen.type);
              setFile(chosen);
            } catch (error) {
              toast.error(errMsg(error));
            }
          }
          e.target.value = "";
        }}
      />
      {file && (
        <p className="truncate text-xs text-kyc-muted">
          <Check className="mr-1 inline size-3 text-kyc-lime" />
          {file.name}
        </p>
      )}
    </div>
  );
}

function KycPage() {
  const { userId } = Route.useRouteContext();
  const { data } = useSuspenseQuery(kycQueryOptions(userId));
  const qc = useQueryClient();
  const upload = useServerFn(uploadKycImage);
  const submit = useServerFn(submitKyc);
  const [type, setType] = useState<"national_id" | "passport" | "driving_licence">("national_id");
  const [number, setNumber] = useState("");
  const [front, setFront] = useState<File | null>(null);
  const [back, setBack] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!data?.kyc_unlocked) return null;
  const status = data.kyc_status as Status;
  const canSubmit = status === "not_verified" || status === "rejected";
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !canSubmit) return;
    if (!front || (type !== "passport" && !back)) {
      setError("Chagua picha zote zinazohitajika.");
      return;
    }
    if (number.trim().length < 3) {
      setError("Weka namba ya kitambulisho.");
      return;
    }
    setError("");
    setBusy(true);
    try {
      const form = new FormData();
      form.set("image", front);
      const frontUpload = await upload({ data: form });
      let backId: string | null = null;
      if (type !== "passport" && back) {
        const form = new FormData();
        form.set("image", back);
        backId = (await upload({ data: form })).id;
      }
      await submit({
        data: { documentType: type, documentNumber: number, front: frontUpload.id, back: backId },
      });
      setFront(null);
      setBack(null);
      setNumber("");
      await qc.invalidateQueries({ queryKey: ["kyc", userId] });
      toast.success("Nyaraka zimetumwa. Ombi lako linasubiri ukaguzi.");
    } catch (error) {
      setError(errMsg(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="kyc-surface mx-auto max-w-xl rounded-lg bg-kyc-background p-5 text-kyc-foreground sm:p-7">
      <Button
        asChild
        variant="ghost"
        className="mb-6 px-0 text-kyc-muted hover:bg-kyc-panel hover:text-kyc-foreground"
      >
        <Link to="/account">
          <ArrowLeft /> Akaunti
        </Link>
      </Button>
      <div className="mb-7 flex flex-wrap items-start justify-between gap-3">
        <div>
          <ShieldCheck className="mb-3 size-9 text-kyc-lime" />
          <h1 className="text-3xl font-bold">KYC Verification</h1>
          <p className="mt-2 text-sm text-kyc-muted">Uthibitisho wa kitambulisho chako.</p>
        </div>
        <KycStatus status={status} />
      </div>
      {status === "pending" && (
        <div role="status" className="space-y-3 border-y border-kyc-border py-6">
          <h2 className="text-xl font-bold">Nyaraka zimepokelewa</h2>
          <p className="text-kyc-muted">
            Nyaraka zako zinakaguliwa. Tafadhali subiri uamuzi wa admin.
          </p>
          <p className="text-xs text-kyc-muted">
            Zimetumwa: {dateTime(data.application?.submitted_at)}
          </p>
        </div>
      )}
      {status === "verified" && (
        <div role="status" className="space-y-3 border-y border-kyc-border py-6">
          <ShieldCheck className="size-12 text-kyc-lime" />
          <h2 className="text-xl font-bold">Akaunti imethibitishwa</h2>
          <p className="text-kyc-muted">Uthibitisho wa kitambulisho chako umekamilika.</p>
          <p className="text-xs text-kyc-muted">{dateTime(data.verified_at)}</p>
        </div>
      )}
      {status === "rejected" && (
        <div role="alert" className="mb-6 border-l-2 border-destructive bg-destructive/10 p-4">
          <p className="font-bold">Ombi limekataliwa</p>
          <p className="mt-1 break-words text-sm">{data.application?.rejection_reason}</p>
          <p className="mt-2 text-sm text-kyc-muted">Unaweza kutuma nyaraka tena.</p>
        </div>
      )}
      {canSubmit && (
        <form onSubmit={send} className="space-y-6">
          <label className="block text-sm font-semibold">
            Aina ya Kitambulisho
            <select
              disabled={busy}
              className="mt-2 h-12 w-full rounded-md border border-kyc-border bg-kyc-panel px-3 text-kyc-foreground"
              value={type}
              onChange={(e) => {
                const value = e.target.value;
                if (
                  value === "national_id" ||
                  value === "passport" ||
                  value === "driving_licence"
                ) {
                  setType(value);
                  setFront(null);
                  setBack(null);
                }
              }}
            >
              {Object.entries(KYC_DOCUMENT_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold">
            Namba ya Kitambulisho <span className="text-kyc-lime">*</span>
            <Input
              className="mt-2 h-12 border-kyc-border bg-kyc-panel text-kyc-foreground"
              disabled={busy}
              required
              minLength={3}
              maxLength={80}
              autoComplete="off"
              value={number}
              onChange={(e) => setNumber(e.target.value)}
            />
          </label>
          <div className={type === "passport" ? "" : "grid gap-5 sm:grid-cols-2"}>
            <DocumentImage
              label={type === "passport" ? "Ukurasa wa picha ya pasipoti" : "Mbele ya Kitambulisho"}
              file={front}
              setFile={setFront}
              disabled={busy}
            />
            {type !== "passport" && (
              <DocumentImage
                label="Nyuma ya Kitambulisho"
                file={back}
                setFile={setBack}
                disabled={busy}
              />
            )}
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button
            type="submit"
            variant="kyc"
            disabled={busy}
            className="h-13 w-full text-base font-extrabold"
          >
            <Upload />
            {busy
              ? "INATUMA NYARAKA…"
              : status === "rejected"
                ? "TUMA NYARAKA TENA"
                : "SUBMIT DOCUMENTS"}
          </Button>
        </form>
      )}
      <p className="mt-6 flex items-start gap-2 border-t border-kyc-border pt-5 text-xs text-kyc-muted">
        <LockKeyhole className="size-4 shrink-0" />
        Nyaraka zako ni za faragha. Zinaonekana kwako na admin anayezikagua pekee.
      </p>
    </section>
  );
}
