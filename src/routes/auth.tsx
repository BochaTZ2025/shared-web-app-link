import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errMsg } from "@/lib/format";
import { seo } from "@/lib/seo";
import { phoneToEmail, pinToPassword } from "@/lib/phone-auth";
import {
  ACTIVE_COUNTRY_LIST,
  COUNTRIES,
  normalizeCountryPhone,
  type CountryCode,
} from "@/lib/countries";
import { detectNetwork, formatLocalPhone } from "@/lib/network";
import { signupSchema } from "@/lib/agents";
import { authErrorMessage } from "@/lib/auth-error";
import { confirmPhoneAccount } from "@/lib/auth-confirm.functions";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { mode: "register" | "login"; promo?: string } => ({
    mode: s["mode"] === "register" ? "register" : "login",
    ...(typeof s["promo"] === "string" ? { promo: s["promo"] } : {}),
  }),
  head: () =>
    seo("Login or Register", "Sign in to WinPari or create a new account to start betting."),
  component: AuthPage,
});

function AuthPage() {
  const { mode, promo } = Route.useSearch();
  const navigate = useNavigate();
  const { user, isStaff, loading } = useAuth();
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [sent, setSent] = useState(false);
  const [f, setF] = useState({
    phone: "",
    password: "",
    confirm: "",
    promo: promo ?? "",
    age: false,
  });
  const [country, setCountry] = useState<CountryCode>("TZ");
  const net = country === "TZ" ? detectNetwork(f.phone) : null;

  useEffect(() => {
    if (user && !loading) navigate({ to: isStaff ? "/admin" : "/", replace: true });
  }, [user, isStaff, loading, navigate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    try {
      if (mode === "register") {
        const parsed = signupSchema.safeParse({ ...f, phone: f.phone.replace(/\s/g, "") });
        if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Invalid input");
        const phone = normalizeCountryPhone(parsed.data.phone, country);
        if (!phone) throw new Error(`Weka namba sahihi ya ${COUNTRIES[country].name}`);
        if (parsed.data.promo) {
          const { data: valid, error: codeError } = await supabase.rpc("check_promo_code", {
            _code: parsed.data.promo,
          });
          if (codeError) throw codeError;
          if (!valid) throw new Error("Promo code si sahihi au imesitishwa");
        }
        const { data, error } = await supabase.auth.signUp({
          email: phoneToEmail(phone),
          password: pinToPassword(parsed.data.password),
          options: {
            emailRedirectTo: window.location.origin,
            data: { phone: "0" + phone.slice(3), promo_code: parsed.data.promo, country },
          },
        });
        if (error) throw new Error(authErrorMessage(error));
        localStorage.setItem("sportwin-returning", "true");
        if (!data.session) {
          // Hosted email confirmation can leave the synthetic phone email
          // unconfirmed; confirm it server-side and sign in immediately.
          try {
            await confirmPhoneAccount({ data: { phone } });
            const { error: signInError } = await supabase.auth.signInWithPassword({
              email: phoneToEmail(phone),
              password: pinToPassword(parsed.data.password),
            });
            if (signInError) throw signInError;
            toast.success("Karibu WinPari!");
          } catch {
            setSent(true);
          }
        } else toast.success("Karibu WinPari!");
      } else {
        const phone = normalizeCountryPhone(f.phone, country);
        if (!phone) throw new Error(`Weka namba sahihi ya ${COUNTRIES[country].name}`);
        const credentials = { email: phoneToEmail(phone), password: pinToPassword(f.password) };
        let { error } = await supabase.auth.signInWithPassword(credentials);
        // Older accounts may predate auto-confirm; confirm once and retry.
        if (
          error &&
          (error.code === "email_not_confirmed" || /email not confirmed/i.test(error.message))
        ) {
          await confirmPhoneAccount({ data: { phone } });
          ({ error } = await supabase.auth.signInWithPassword(credentials));
        }
        if (error) throw new Error(authErrorMessage(error));
        localStorage.setItem("sportwin-returning", "true");
        toast.success("Welcome back to WinPari");
      }
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto min-h-[65dvh] max-w-md">
      <div className="overflow-hidden">
        <div className="flex items-center justify-between border-b py-3">
          <span className="flex items-center gap-2 text-sm">
            {COUNTRIES[country].flag} {COUNTRIES[country].name}
          </span>
          <select
            aria-label="Nchi / Country"
            value={country}
            onChange={(e) => setCountry(e.target.value as CountryCode)}
            className="max-w-36 border-0 bg-background text-xs text-primary"
          >
            {ACTIVE_COUNTRY_LIST.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="py-8 text-center">
          <h1 className="text-xl font-bold">
            {mode === "register" ? "Jiunge na WinPari" : "Ingia WinPari"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">kwa namba yako ya simu</p>
        </div>
        <div className="grid grid-cols-2 border-b">
          {(["login", "register"] as const).map((m) => (
            <Link
              key={m}
              to="/auth"
              search={{ mode: m, ...(promo ? { promo } : {}) }}
              className={`py-3 text-center text-sm font-bold uppercase ${mode === m ? "border-b-2 border-primary text-primary" : "text-muted-foreground"}`}
            >
              {m === "login" ? "Login" : "Join now"}
            </Link>
          ))}
        </div>
        {sent ? (
          <div className="p-6 text-center">
            <h2 className="text-2xl font-bold">Akaunti imeundwa</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Sasa ingia kwa namba yako na password.
            </p>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4 px-3 py-6">
            <Field label="Namba ya simu">
              <div className="relative">
                <Input
                  value={f.phone}
                  onChange={(e) => setF({ ...f, phone: formatLocalPhone(e.target.value) })}
                  placeholder={COUNTRIES[country].placeholder}
                  inputMode="tel"
                  autoComplete="tel"
                  className="h-12 pr-24 text-base"
                  required
                />
                {net && (
                  <span className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-muted px-2 py-1 text-xs font-bold text-primary">
                    {net.name}
                  </span>
                )}
              </div>
              {net && (
                <p className="text-xs text-muted-foreground">
                  Mtandao umegunduliwa: {net.name} · {net.wallet}
                </p>
              )}
            </Field>
            <Field label="Password (tarakimu 4)">
              <Input
                type="password"
                value={f.password}
                onChange={(e) =>
                  setF({ ...f, password: e.target.value.replace(/\D/g, "").slice(0, 4) })
                }
                inputMode="numeric"
                pattern="\d{4}"
                maxLength={4}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                required
              />
            </Field>
            {mode === "register" && (
              <>
                <Field label="Confirm Password">
                  <Input
                    aria-label="Confirm Password"
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={f.confirm}
                    onChange={(e) =>
                      setF({ ...f, confirm: e.target.value.replace(/\D/g, "").slice(0, 4) })
                    }
                    required
                    autoComplete="new-password"
                  />
                </Field>
                <Field label="Agent Promo Code (optional)">
                  <Input
                    aria-label="Agent Promo Code (optional)"
                    maxLength={20}
                    value={f.promo}
                    onChange={(e) => setF({ ...f, promo: e.target.value.toUpperCase() })}
                    autoComplete="off"
                  />
                </Field>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={f.age}
                    onChange={(e) => setF({ ...f, age: e.target.checked })}
                  />
                  Nina miaka 18 au zaidi.
                </label>
              </>
            )}
            <Button type="submit" className="w-full font-bold uppercase" size="lg" disabled={busy}>
              {busy ? "Please wait…" : mode === "login" ? "Log in" : "Create account"}
            </Button>
            {mode === "register" && (
              <Link
                className="block text-center text-sm font-bold text-primary"
                to="/auth"
                search={{ mode: "login", ...(promo ? { promo } : {}) }}
              >
                ALREADY HAVE AN ACCOUNT? LOGIN
              </Link>
            )}
          </form>
        )}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label>{label}</Label>
      {children}
    </div>
  );
}
