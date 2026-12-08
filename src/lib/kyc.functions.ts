import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { kycSubmissionSchema, validateKycImage } from "@/lib/kyc";

export const getMyKyc = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: account, error } = await context.supabase
      .from("user_kyc")
      .select("kyc_unlocked,kyc_status,verified_at")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw new Error("Imeshindikana kusoma akaunti.");
    if (!account?.kyc_unlocked) return null;
    const { data: application, error: applicationError } = await context.supabase
      .from("kyc_applications")
      .select("id,document_type,document_number,status,rejection_reason,submitted_at,reviewed_at")
      .eq("user_id", context.userId)
      .order("submitted_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (applicationError) throw new Error("Imeshindikana kusoma ombi.");
    return { ...account, application };
  });

export const uploadKycImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: FormData) => {
    if (!(data instanceof FormData)) throw new Error("Picha haijatumwa.");
    const file = data.get("image");
    if (!(file instanceof File)) throw new Error("Chagua picha.");
    validateKycImage(file.size, file.type);
    return data;
  })
  .handler(async ({ data, context }) => {
    const { data: account, error } = await context.supabase
      .from("user_kyc")
      .select("kyc_unlocked,kyc_status")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error || !account?.kyc_unlocked) throw new Error("KYC haijafunguliwa kwa akaunti hii.");
    if (["pending", "verified"].includes(account.kyc_status)) throw new Error("Ombi lipo tayari.");
    const file = data.get("image");
    if (!(file instanceof File)) throw new Error("Chagua picha.");
    validateKycImage(file.size, file.type);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { fileTypeFromBuffer } = await import("file-type");
    const type = await fileTypeFromBuffer(bytes).catch(() => undefined);
    validateKycImage(bytes.length, type?.mime ?? "");
    if (!type || type.mime !== file.type) throw new Error("Aina ya picha haikubaliki.");
    const id = crypto.randomUUID();
    const path = `${context.userId}/${id}.${type.ext}`;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const image = new Blob([await file.arrayBuffer()], { type: type.mime });
    const { error: uploadError } = await supabaseAdmin.storage
      .from("kyc-documents")
      .upload(path, image, { contentType: type.mime, upsert: false });
    if (uploadError) throw new Error("Picha haijahifadhiwa. Jaribu tena.");
    const { error: recordError } = await supabaseAdmin
      .from("kyc_uploads")
      .insert({ id, user_id: context.userId, path, mime_type: type.mime, byte_size: bytes.length });
    if (recordError) {
      await supabaseAdmin.storage.from("kyc-documents").remove([path]);
      throw new Error("Picha haijahifadhiwa. Jaribu tena.");
    }
    return { id };
  });

export const submitKyc = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: z.input<typeof kycSubmissionSchema>) => kycSubmissionSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { data: account, error: accountError } = await context.supabase
      .from("user_kyc")
      .select("kyc_unlocked")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (accountError || !account?.kyc_unlocked)
      throw new Error("KYC haijafunguliwa kwa akaunti hii.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: id, error } = await supabaseAdmin.rpc("submit_kyc_application", {
      _user_id: context.userId,
      _document_type: data.documentType,
      _document_number: data.documentNumber,
      _front: data.front,
      ...(data.back ? { _back: data.back } : {}),
    });
    if (error)
      throw new Error("Ombi halijatumwa. Hakikisha nyaraka zote zipo na hakuna ombi linalosubiri.");
    return { id };
  });

export const getKycPreview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { applicationId: string }) =>
    z.object({ applicationId: z.string().uuid() }).parse(data),
  )
  .handler(async ({ data, context }) => {
    // RLS grants access only to the owner or an administrator.
    const { data: application, error } = await context.supabase
      .from("kyc_applications")
      .select("user_id,front_upload_id,back_upload_id")
      .eq("id", data.applicationId)
      .maybeSingle();
    if (error || !application) throw new Error("Huna ruhusa ya kuona nyaraka hizi.");
    const { data: account } = await context.supabase
      .from("user_kyc")
      .select("kyc_unlocked")
      .eq("user_id", application.user_id)
      .maybeSingle();
    if (!account?.kyc_unlocked) throw new Error("Huna ruhusa.");
    const ids = [application.front_upload_id, application.back_upload_id].filter(
      (id): id is string => !!id,
    );
    const { data: uploads, error: uploadsError } = await context.supabase
      .from("kyc_uploads")
      .select("id,path")
      .in("id", ids);
    if (uploadsError || !uploads || uploads.length !== ids.length)
      throw new Error("Nyaraka hazipatikani.");
    const preview = async (id: string | null) => {
      const upload = uploads.find((u) => u.id === id);
      if (!upload) return null;
      const { data: signed, error: signedError } = await context.supabase.storage
        .from("kyc-documents")
        .createSignedUrl(upload.path, 120);
      if (signedError || !signed) throw new Error("Picha haipatikani.");
      const browserOrigin = import.meta.env["VITE_SUPABASE_URL"];
      const url = new URL(signed.signedUrl);
      return browserOrigin
        ? `${browserOrigin.replace(/\/$/, "")}${url.pathname}${url.search}`
        : signed.signedUrl;
    };
    return {
      front: await preview(application.front_upload_id),
      back: await preview(application.back_upload_id),
    };
  });

export const listAdminKyc = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { search: string; status: string; page: number }) =>
    z
      .object({
        search: z.string().max(100),
        status: z.enum(["all", "not_verified", "pending", "verified", "rejected"]),
        page: z.number().int().min(0).max(10000),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: admin, error: roleError } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (roleError || !admin) throw new Error("Admin pekee anaweza kukagua KYC.");
    const search = data.search.replace(/[^\p{L}\p{N}@. +_-]/gu, "").trim();
    let users = context.supabase
      .from("user_kyc")
      .select("*,profiles!inner(full_name,email,phone)", { count: "exact" })
      .eq("kyc_unlocked", true)
      .order("unlocked_at", { ascending: false });
    if (data.status !== "all") users = users.eq("kyc_status", data.status);
    if (search)
      users = users.or(
        `full_name.ilike.%${search}%,email.ilike.%${search}%,phone.ilike.%${search}%`,
        { referencedTable: "profiles" },
      );
    const { data: accounts, error, count } = await users.range(data.page * 50, data.page * 50 + 49);
    if (error) throw new Error("Orodha ya KYC haipatikani.");
    if (!accounts?.length) return { accounts: [], applications: [], count: count ?? 0 };
    const { data: applications, error: applicationError } = await context.supabase
      .from("kyc_applications")
      .select("*")
      .in(
        "user_id",
        accounts.map((a) => a.user_id),
      )
      .order("submitted_at", { ascending: false });
    if (applicationError) throw new Error("Maombi hayapatikani.");
    return { accounts, applications: applications ?? [], count: count ?? 0 };
  });

export const reviewKyc = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { applicationId: string; approve: boolean; reason: string }) =>
    z
      .object({
        applicationId: z.string().uuid(),
        approve: z.boolean(),
        reason: z.string().trim().max(1000),
      })
      .refine((d) => d.approve || d.reason.length >= 3, "Weka sababu ya kukataa.")
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("admin_review_kyc", {
      _application_id: data.applicationId,
      _approve: data.approve,
      _reason: data.reason,
    });
    if (error) throw new Error("Huna ruhusa au ombi limekaguliwa tayari.");
    return { ok: true };
  });
