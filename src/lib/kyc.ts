import { z } from "zod";

export const KYC_MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const KYC_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const kycSubmissionSchema = z
  .object({
    documentType: z.enum(["national_id", "passport", "driving_licence"]),
    documentNumber: z.string().trim().min(3).max(80),
    front: z.string().uuid(),
    back: z.string().uuid().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.documentType !== "passport" && !data.back)
      ctx.addIssue({ code: "custom", path: ["back"], message: "Picha ya nyuma inahitajika" });
    if (data.documentType === "passport" && data.back)
      ctx.addIssue({
        code: "custom",
        path: ["back"],
        message: "Pasipoti inahitaji ukurasa wa picha pekee",
      });
    if (data.front === data.back)
      ctx.addIssue({ code: "custom", path: ["back"], message: "Chagua picha mbili tofauti" });
  });

export type KycStatus = "not_verified" | "pending" | "verified" | "rejected";
export const KYC_STATUS_LABELS: Record<KycStatus, string> = {
  not_verified: "NOT VERIFIED",
  pending: "PENDING",
  verified: "VERIFIED",
  rejected: "REJECTED",
};
export const KYC_DOCUMENT_LABELS: Record<string, string> = {
  national_id: "Kitambulisho cha Taifa / National ID",
  passport: "Pasipoti / Passport",
  driving_licence: "Leseni ya Udereva / Driving Licence",
};

export function validateKycImage(size: number, mime: string) {
  if (size <= 0 || size > KYC_MAX_IMAGE_BYTES) throw new Error("Picha lazima iwe hadi 4MB.");
  if (!KYC_IMAGE_TYPES.includes(mime)) throw new Error("Tumia picha ya JPG, PNG au WebP.");
}
