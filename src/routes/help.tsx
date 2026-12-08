import { createFileRoute } from "@tanstack/react-router";
import { Phone, MessageCircle, Mail } from "lucide-react";
import { useSettings } from "@/lib/auth";
import { usePrefs } from "@/lib/prefs";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/help")({
  head: () =>
    seo(
      "Msaada / Help center",
      "Wasiliana na timu ya msaada kwa simu na soma majibu ya maswali ya kawaida.",
    ),
  component: Help,
});

const FAQ: Record<"sw" | "en", [string, string][]> = {
  sw: [
    [
      "Ninawekaje bet?",
      "Gusa odds za mechi kuiongeza kwenye tiketi, weka dau kisha bonyeza Place bet.",
    ],
    [
      "Ninawekaje pesa?",
      "Nenda Pochi, weka namba yako na kiasi, kisha bonyeza Weka pesa sasa. Thibitisha ombi kwenye simu yako.",
    ],
    [
      "Ninatoaje pesa?",
      "Kwenye Pochi, jaza namba na kiasi kisha omba kutoa. Timu yetu itakagua na kutuma pesa.",
    ],
    [
      "Aviator inachezwaje?",
      "Weka dau, ndege inapaa na kizidishi kinaongezeka. Bonyeza Toa kabla ndege haijaruka.",
    ],
    [
      "Kucheza kwa uwajibikaji",
      "Ni kwa watu wenye miaka 18+. Tupigie kuweka kikomo au kujizuia kucheza.",
    ],
  ],
  en: [
    [
      "How do I place a bet?",
      "Tap the odds of a match to add it to your betslip, enter a stake and press Place bet.",
    ],
    [
      "How do I deposit?",
      "Open Wallet, enter your phone and amount, then tap Deposit now. Confirm the prompt on your phone.",
    ],
    [
      "How do I withdraw?",
      "In Wallet, fill in your phone and amount and request a withdrawal. Our team reviews and sends it.",
    ],
    [
      "How does Aviator work?",
      "Place a stake, the plane takes off and the multiplier rises. Cash out before it flies away.",
    ],
    ["Responsible gambling", "Adults 18+ only. Call us to set limits or self-exclude."],
  ],
};

function Help() {
  const s = useSettings().data;
  const { t, lang } = usePrefs();
  const phone = s?.support_phone ?? "";
  const wa = phone.replace(/\D/g, "").replace(/^0/, "255");
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-extrabold uppercase">{t("help")}</h1>
      <div className="border-y py-5 text-center">
        <p className="text-sm text-muted-foreground">{t("helpIntro")}</p>
        <p className="mt-2 font-display text-3xl font-extrabold">{phone}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Button size="lg" asChild>
            <a href={`tel:${phone.replace(/\s/g, "")}`}>
              <Phone />
              {t("callUs")}
            </a>
          </Button>
          <Button size="lg" variant="outline" asChild>
            <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">
              <MessageCircle />
              WhatsApp
            </a>
          </Button>
          {s?.support_email && (
            <Button size="lg" variant="outline" asChild>
              <a href={`mailto:${s.support_email}`}>
                <Mail />
                Email
              </a>
            </Button>
          )}
        </div>
        {s?.support_email && (
          <p className="mt-3 text-sm text-muted-foreground">{s.support_email}</p>
        )}
        <div className="hidden"></div>
      </div>
      <h2 className="text-lg font-bold">{t("faq")}</h2>
      <Accordion type="single" collapsible className="border-y bg-card px-4">
        {FAQ[lang].map(([q, a]) => (
          <AccordionItem key={q} value={q}>
            <AccordionTrigger>{q}</AccordionTrigger>
            <AccordionContent>{a}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  );
}
