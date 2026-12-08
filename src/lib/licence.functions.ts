import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export const uploadLicenceEvidence = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: FormData) => {
    if (!(data instanceof FormData)) throw new Error("Chagua nyaraka");
    return data;
  })
  .handler(async ({ data, context }) => {
    const { data: admin, error } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (error || !admin) throw new Error("Admin pekee");
    const fields = z
      .object({
        licence_number: z.string().trim().min(3).max(100),
        qr_number: z.string().trim().max(100),
        source_reference: z.string().trim().max(1000),
      })
      .parse(
        Object.fromEntries(
          ["licence_number", "qr_number", "source_reference"].map((k) => [k, data.get(k) ?? ""]),
        ),
      );
    const file = data.get("file");
    if (!(file instanceof File) || file.size < 1 || file.size > 4 * 1024 * 1024)
      throw new Error("Nyaraka zisizidi 4MB");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { fileTypeFromBuffer } = await import("file-type");
    const type = await fileTypeFromBuffer(bytes);
    if (!type || !["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(type.mime))
      throw new Error("Weka JPG, PNG, WebP au PDF");
    const id = crypto.randomUUID();
    const path = `${context.userId}/${id}.${type.ext}`;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error: uploadError } = await supabaseAdmin.storage
      .from("licence-evidence")
      .upload(path, file, { contentType: type.mime, upsert: false });
    if (uploadError) throw new Error("Nyaraka hazijahifadhiwa");
    const { error: recordError } = await supabaseAdmin
      .from("licence_evidence")
      .insert({ id, path, uploaded_by: context.userId, ...fields });
    if (recordError) {
      await supabaseAdmin.storage.from("licence-evidence").remove([path]);
      throw new Error("Nyaraka hazijahifadhiwa");
    }
    return { id };
  });
export const previewLicenceEvidence = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { id: string }) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("licence_evidence")
      .select("path")
      .eq("id", data.id)
      .maybeSingle();
    if (error || !row) throw new Error("Huna ruhusa");
    const { data: signed, error: signError } = await context.supabase.storage
      .from("licence-evidence")
      .createSignedUrl(row.path, 120);
    if (signError || !signed) throw new Error("Nyaraka hazipatikani");
    const url = new URL(signed.signedUrl);
    const origin = import.meta.env["VITE_SUPABASE_URL"];
    return {
      url: origin ? `${origin.replace(/\/$/, "")}${url.pathname}${url.search}` : signed.signedUrl,
    };
  });
