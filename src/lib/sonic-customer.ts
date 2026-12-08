import { z } from "zod";

export function sonicCustomer(
  profile: { full_name: string | null; email: string | null },
  authEmail: unknown,
) {
  const profileEmail = z.string().email().safeParse(profile.email?.trim());
  const accountEmail = z.string().email().safeParse(authEmail);
  const email = profileEmail.success
    ? profileEmail.data
    : accountEmail.success
      ? accountEmail.data
      : null;
  if (!email) throw new Error("Taarifa za akaunti hazipatikani; wasiliana na msaada.");
  return { buyer_name: profile.full_name?.trim() || "WinPari customer", buyer_email: email };
}
