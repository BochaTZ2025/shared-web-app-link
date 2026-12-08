import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Lang = "sw" | "en";
export type Theme = "light" | "dark";

const DICT = {
  home: ["Nyumbani", "Home"],
  live: ["Mubashara", "Live"],
  upcoming: ["Zijazo", "Upcoming"],
  betslip: ["Tiketi", "Betslip"],
  myBets: ["Bets Zangu", "My Bets"],
  account: ["Akaunti", "Account"],
  promotions: ["Ofa", "Promotions"],
  casino: ["Kasino", "Casino"],
  login: ["INGIA", "LOGIN"],
  join: ["JISAJILI", "JOIN NOW"],
  signOut: ["Toka", "Sign out"],
  settings: ["Mipangilio", "Settings"],
  language: ["Lugha", "Language"],
  theme: ["Mwonekano", "Appearance"],
  light: ["Mwanga", "Light"],
  dark: ["Giza", "Dark"],
  wallet: ["Pochi", "Wallet"],
  help: ["Msaada", "Help center"],
  balance: ["Salio", "Balance"],
  deposit: ["Weka pesa", "Deposit"],
  withdraw: ["Toa pesa", "Withdraw"],
  amount: ["Kiasi", "Amount"],
  phone: ["Namba ya simu", "Phone number"],
  provider: ["Mtandao", "Provider"],
  payNow: ["Weka pesa sasa", "Deposit now"],
  processing: ["Inashughulikia…", "Processing…"],
  depositNote: [
    "Utapokea ombi la kulipa kwenye simu yako. Salio litaongezeka malipo yakithibitishwa.",
    "You will get a payment prompt on your phone. Your balance updates once payment is confirmed.",
  ],
  depositStarted: [
    "Ombi la malipo limetumwa. Thibitisha kwenye simu yako.",
    "Payment request sent. Confirm it on your phone.",
  ],
  requestWithdraw: ["Toa pesa", "Withdraw"],
  withdrawNote: [
    "Kiwango cha juu TZS 15,000,000 kwa siku (Tanzania).",
    "Maximum TZS 15,000,000 per day (Tanzania).",
  ],
  withdrawSent: ["Ombi la kutoa limetumwa", "Withdrawal requested"],
  transactions: ["Miamala", "Transactions"],
  callUs: ["Tupigie simu", "Call us"],
  helpIntro: [
    "Una swali au tatizo? Tupigie, tutakusaidia.",
    "Have a question or a problem? Call us and we'll help.",
  ],
  faq: ["Maswali yanayoulizwa mara kwa mara", "Frequently asked questions"],
  noTx: ["Hakuna miamala bado", "No transactions yet"],
} as const;
export type TKey = keyof typeof DICT;

type Prefs = {
  lang: Lang;
  theme: Theme;
  setLang: (l: Lang) => void;
  setTheme: (t: Theme) => void;
  t: (k: TKey) => string;
};
const Ctx = createContext<Prefs | null>(null);

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [lang, setLangS] = useState<Lang>("sw");
  const [theme, setThemeS] = useState<Theme>("dark");
  useEffect(() => {
    const l = localStorage.getItem("sw-lang");
    const th = localStorage.getItem("sw-theme");
    if (l === "en" || l === "sw") setLangS(l);
    if (th === "dark" || th === "light") setThemeS(th);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.lang = lang;
  }, [theme, lang]);
  const setLang = (l: Lang) => {
    setLangS(l);
    localStorage.setItem("sw-lang", l);
  };
  const setTheme = (t: Theme) => {
    setThemeS(t);
    localStorage.setItem("sw-theme", t);
  };
  const t = (k: TKey) => DICT[k][lang === "sw" ? 0 : 1];
  return <Ctx.Provider value={{ lang, theme, setLang, setTheme, t }}>{children}</Ctx.Provider>;
}

export function usePrefs() {
  const c = useContext(Ctx);
  if (!c) throw new Error("usePrefs must be inside PrefsProvider");
  return c;
}
