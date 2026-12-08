import { describe, expect, it } from "vitest";
import { KYC_MAX_IMAGE_BYTES, kycSubmissionSchema, validateKycImage } from "@/lib/kyc";

const front = "11111111-1111-4111-8111-111111111111";
const back = "22222222-2222-4222-8222-222222222222";
const submission = { documentNumber: "TZ123456", front, back };

describe("private KYC document requirements", () => {
  it("accepts JPG, PNG and WebP images", () => {
    for (const mime of ["image/jpeg", "image/png", "image/webp"]) {
      expect(() => validateKycImage(1024, mime)).not.toThrow();
    }
    expect(() => validateKycImage(1024, "application/pdf")).toThrow();
    expect(() => validateKycImage(1024, "image/svg+xml")).toThrow();
  });
  it("limits each image to 4MB and rejects empty files", () => {
    expect(KYC_MAX_IMAGE_BYTES).toBe(4 * 1024 * 1024);
    expect(() => validateKycImage(4 * 1024 * 1024, "image/png")).not.toThrow();
    expect(() => validateKycImage(4 * 1024 * 1024 + 1, "image/png")).toThrow();
    expect(() => validateKycImage(0, "image/png")).toThrow();
  });
  it("requires front and back for a national ID", () => {
    expect(
      kycSubmissionSchema.safeParse({ ...submission, documentType: "national_id" }).success,
    ).toBe(true);
    expect(
      kycSubmissionSchema.safeParse({ ...submission, documentType: "national_id", back: null })
        .success,
    ).toBe(false);
  });
  it("requires front and back for a driving licence", () => {
    expect(
      kycSubmissionSchema.safeParse({ ...submission, documentType: "driving_licence" }).success,
    ).toBe(true);
    expect(
      kycSubmissionSchema.safeParse({ ...submission, documentType: "driving_licence", back: null })
        .success,
    ).toBe(false);
  });
  it("requires only the passport photo page", () => {
    expect(
      kycSubmissionSchema.safeParse({ ...submission, documentType: "passport", back: null })
        .success,
    ).toBe(true);
    expect(kycSubmissionSchema.safeParse({ ...submission, documentType: "passport" }).success).toBe(
      false,
    );
  });
  it("requires a document number", () => {
    expect(
      kycSubmissionSchema.safeParse({
        ...submission,
        documentType: "national_id",
        documentNumber: " ",
      }).success,
    ).toBe(false);
  });
  it("rejects reusing the front upload as the back", () => {
    expect(
      kycSubmissionSchema.safeParse({ ...submission, documentType: "national_id", back: front })
        .success,
    ).toBe(false);
  });
});
