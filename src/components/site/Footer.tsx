import { Link } from "@tanstack/react-router";
import { ArrowUp, Download, Smartphone, Mail, Phone, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSettings } from "@/lib/auth";
import { usePrefs } from "@/lib/prefs";
import { networkImages } from "@/lib/network-images";
import gbtLogo from "@/assets/gaming_board_tanzania.png.asset.json";
import coatOfArms from "@/assets/tanzania_coat_of_arms.jpeg.asset.json";
import { footerText } from "@/lib/footer-settings";

const sports = [
  { slug: "football", sw: "Mpira wa miguu", en: "Football" },
  { slug: "basketball", sw: "Mpira wa kikapu", en: "Basketball" },
  { slug: "efootball", sw: "eFootball", en: "eFootball" },
  { slug: "tennis", sw: "Tenisi", en: "Tennis" },
];

export function Footer() {
  const { lang, setLang } = usePrefs();
  const sw = lang === "sw";
  const settings = useSettings().data;
  const words = footerText(settings?.homepage, settings?.brand_name);
  const email = settings?.support_email || "Bongowintz@gmail.com";
  const phone = settings?.support_phone || "0708989251";
  const whatsapp = phone.replace(/\D/g, "").replace(/^0/, "255");
  const linkClass =
    "inline-flex min-h-8 items-center text-sm text-foreground transition-colors hover:text-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring";
  const headingClass = "text-sm font-bold text-foreground/60";

  return (
    <footer className="mt-6 border-t bg-card text-foreground">
      <div className="mx-auto max-w-5xl px-5 py-8 sm:px-6">
        <section
          aria-labelledby="footer-app"
          className="mb-7 flex flex-wrap items-center justify-between gap-4 border-b border-foreground/20 pb-6"
        >
          <div className="flex items-center gap-3">
            <Smartphone className="size-8 shrink-0 text-gold" aria-hidden="true" />
            <div>
              <h2 id="footer-app" className="font-display text-xl font-bold">
                WinPari App
              </h2>
              <p className="text-sm text-foreground/60">Android</p>
            </div>
          </div>
          <Button asChild variant="gold" className="min-h-11 w-full sm:w-auto">
            <a
              href="https://www.appcreator24.com/app4239259-4jpzsx"
              target="_blank"
              rel="noopener noreferrer"
            >
              <Download aria-hidden="true" />
              {sw ? "Pakua app" : "Download app"}
            </a>
          </Button>
        </section>
        <div className="pb-7">
          <div className="flex items-center gap-3 text-center text-sm text-foreground/60">
            <span className="h-px flex-1 bg-foreground/20" />
            <span>Gaming Board of Tanzania</span>
            <span className="h-px flex-1 bg-foreground/20" />
          </div>
          <div className="mt-5 flex items-center justify-center gap-4">
            <img
              src={coatOfArms.url}
              alt="Nembo ya Taifa ya Tanzania"
              loading="lazy"
              width="80"
              height="80"
              className="h-20 w-20 rounded-md bg-card object-contain p-1"
            />
            <img
              src={gbtLogo.url}
              alt="Gaming Board of Tanzania"
              loading="lazy"
              width="140"
              height="80"
              className="h-20 w-36 rounded-md bg-card object-contain p-1"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-6 border-y border-foreground/20 py-6">
          <nav aria-label={sw ? "Michezo" : "Sports"}>
            <h2 className={headingClass}>{sw ? "Michezo" : "Sport"}</h2>
            <ul className="mt-2">
              {sports.map((sport) => (
                <li key={sport.slug}>
                  <Link className={linkClass} to="/sport/$slug" params={{ slug: sport.slug }}>
                    {sw ? sport.sw : sport.en}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <nav className="row-span-2" aria-label={sw ? "Kituo cha msaada" : "Help center"}>
            <h2 className={headingClass}>{sw ? "Kituo cha msaada" : "Help Center"}</h2>
            <ul className="mt-2">
              <li>
                <Link className={linkClass} to="/wallet">
                  {sw ? "Weka pesa" : "Deposit"}
                </Link>
              </li>
              <li>
                <Link className={linkClass} to="/help">
                  {sw ? "Msaada" : "Help"}
                </Link>
              </li>
              <li>
                <Link className={linkClass} to="/my-bets">
                  {sw ? "Kamari zangu" : "My bets"}
                </Link>
              </li>
              <li>
                <Link className={linkClass} to="/promotions">
                  {sw ? "Ofa na zawadi" : "Promotions"}
                </Link>
              </li>
              <li>
                <Link className={linkClass} to="/account">
                  {sw ? "Akaunti" : "Account"}
                </Link>
              </li>
            </ul>
          </nav>
          <nav aria-label={sw ? "Michezo ya kasino" : "Games"}>
            <h2 className={headingClass}>{sw ? "Kasino" : "Games"}</h2>
            <ul className="mt-2">
              <li>
                <Link className={linkClass} to="/casino">
                  {sw ? "Kasino" : "Casino"}
                </Link>
              </li>
              <li>
                <Link className={linkClass} to="/virtuals">
                  {sw ? "Michezo pepe" : "Virtuals"}
                </Link>
              </li>
              <li>
                <Link className={linkClass} to="/aviator">
                  Aviator
                </Link>
              </li>
            </ul>
          </nav>
        </div>

        <div className="grid grid-cols-2 gap-6 border-b border-foreground/20 py-6">
          <section aria-labelledby="footer-support">
            <h2 id="footer-support" className={headingClass}>
              {sw ? "Wasiliana nasi" : "Contact us"}
            </h2>
            <div className="mt-3 flex items-center gap-4">
              <a
                href={`https://wa.me/${whatsapp}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex size-9 items-center justify-center hover:text-gold"
                aria-label="WhatsApp"
                title="WhatsApp"
              >
                <MessageCircle className="size-7" />
              </a>
              <a
                href={`tel:${phone}`}
                className="inline-flex size-9 items-center justify-center hover:text-gold"
                aria-label={sw ? "Piga simu" : "Call support"}
                title={phone}
              >
                <Phone className="size-6" />
              </a>
              <a
                href={`mailto:${email}`}
                className="inline-flex size-9 items-center justify-center hover:text-gold"
                aria-label={sw ? "Barua pepe" : "Email support"}
                title={email}
              >
                <Mail className="size-7" />
              </a>
            </div>
          </section>
          <section aria-labelledby="footer-payments">
            <h2 id="footer-payments" className={headingClass}>
              {sw ? "Njia za malipo" : "Payment Method"}
            </h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {Object.entries(networkImages).map(([id, image]) => (
                <img
                  key={id}
                  src={image.url}
                  alt={image.name}
                  loading="lazy"
                  width="36"
                  height="36"
                  className="size-9 shrink-0 object-contain"
                />
              ))}
            </div>
          </section>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-foreground/20 py-5">
          <h2 className={headingClass}>{sw ? "Badili lugha" : "Change Language"}</h2>
          <div
            className="flex items-center rounded-full bg-foreground/10 p-1"
            role="group"
            aria-label={sw ? "Lugha" : "Language"}
          >
            <Button
              variant="ghost"
              size="sm"
              aria-pressed={lang === "en"}
              className={`rounded-full px-3 ${lang === "en" ? "bg-foreground/15 text-foreground" : "text-foreground/60"}`}
              onClick={() => setLang("en")}
            >
              🇬🇧 EN
            </Button>
            <Button
              variant="ghost"
              size="sm"
              aria-pressed={lang === "sw"}
              className={`rounded-full px-3 ${lang === "sw" ? "bg-foreground/15 text-foreground" : "text-foreground/60"}`}
              onClick={() => setLang("sw")}
            >
              🇹🇿 SW
            </Button>
          </div>
        </div>

        <section
          aria-labelledby="footer-licence"
          className="space-y-4 pt-6 text-sm leading-relaxed text-foreground/60"
        >
          <h2 id="footer-licence" className="font-display text-xl text-foreground break-words">
            {words.title}
          </h2>
          <p className="whitespace-pre-line break-words">
            {sw ? words.message_sw : words.message_en}
          </p>
        </section>
        <div className="flex justify-center pt-5">
          <Button
            variant="ghost"
            className="h-auto max-w-full gap-2 whitespace-normal break-words text-foreground hover:text-gold"
            onClick={() =>
              window.scrollTo({
                top: 0,
                behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
                  ? "instant"
                  : "smooth",
              })
            }
          >
            <ArrowUp className="size-5 shrink-0" />
            {sw ? words.back_sw : words.back_en}
          </Button>
        </div>
        <p className="mt-6 border-t border-foreground/20 pt-5 text-sm leading-relaxed text-foreground/60">
          WARNING: “Betting is addictive and can be psychologically harmful.” Over 18s only (No
          minors allowed). Tanzanian law prohibits betting if you are under 18 years of age.
        </p>
      </div>
    </footer>
  );
}
