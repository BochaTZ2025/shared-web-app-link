import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { phoneToEmail } from "@/lib/phone-auth";

/**
 * Accounts use phone-derived synthetic emails that can never receive mail,
 * so hosted email confirmation must not block them. This marks the account's
 * synthetic email as confirmed server-side. It grants no access by itself:
 * signing in still requires the account PIN.
 */
export const confirmPhoneAccount = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) =>
    z.object({ phone: z.string().regex(/^\d{9,15}$/) }).parse(data),
  )
  .handler(async ({ data }) => {
    const email = phoneToEmail(data.phone);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // generateLink resolves the user id for this email without sending anything.
    const { data: link, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: "recovery",
      email,
    });
    if (linkError || !link.user) throw new Error("Akaunti ya namba hii haipo.");
    if (!link.user.email_confirmed_at) {
      const { error } = await supabaseAdmin.auth.admin.updateUserById(link.user.id, {
        email_confirm: true,
      });
      if (error) throw new Error("Imeshindikana kuthibitisha akaunti. Jaribu tena.");
    }
    return { confirmed: true };
  });
