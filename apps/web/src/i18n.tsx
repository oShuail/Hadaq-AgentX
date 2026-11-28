// Arabic and English (owner: Omar). Arabic is the default; the choice is kept in this browser. Every string sits next to
// its translation where it is used: t("Layers", "الطبقات"). Switching sets <html lang dir>, so the HUD mirrors in
// Arabic (the CSS uses logical properties: inset-inline-start, margin-inline-end ...). The 3D scene does not mirror.
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";

export type Lang = "ar" | "en";

const KEY = "hadaq.lang";

function stored(): Lang {
  try {
    const v = window.localStorage.getItem(KEY);
    if (v === "ar" || v === "en") return v;
  } catch {
    // storage blocked: default
  }
  // ?lang=en in the address works too (handy for a second screen at the exhibition)
  const q = new URLSearchParams(window.location.search).get("lang");
  return q === "en" ? "en" : "ar";
}

interface LangState {
  lang: Lang;
  setLang: (l: Lang) => void;
}

const LangContext = createContext<LangState>({ lang: "ar", setLang: () => undefined });

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(stored);
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      window.localStorage.setItem(KEY, l);
    } catch {
      // not kept, still switched
    }
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    document.title = lang === "ar" ? "حَدَق · التوأم الرقمي للطريف" : "Hadaq · At-Turaif digital twin";
  }, [lang]);
  const value = useMemo(() => ({ lang, setLang }), [lang, setLang]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export interface T {
  lang: Lang;
  ar: boolean;
  dir: "rtl" | "ltr";
  /** the string in the current language */
  t: (en: string, ar: string) => string;
  /** a number with Latin digits (the team's choice for both languages) */
  num: (n: number, digits?: number) => string;
  /** a date and time in Riyadh time, in the current language */
  date: (iso: string | Date | null | undefined, opts?: Intl.DateTimeFormatOptions) => string;
  setLang: (l: Lang) => void;
}

export function useT(): T {
  const { lang, setLang } = useContext(LangContext);
  return useMemo(() => {
    const ar = lang === "ar";
    const locale = ar ? "ar-SA-u-nu-latn-ca-gregory" : "en-GB";
    return {
      lang,
      ar,
      dir: ar ? "rtl" : "ltr",
      t: (en: string, arText: string) => (ar ? arText : en),
      num: (n: number, digits = 0) => n.toLocaleString(ar ? "ar-SA-u-nu-latn" : "en-GB", { maximumFractionDigits: digits }),
      date: (iso, opts = { dateStyle: "medium", timeStyle: "short" }) => {
        if (!iso) return "";
        const d = iso instanceof Date ? iso : new Date(iso);
        return Number.isNaN(d.getTime()) ? "" : d.toLocaleString(locale, { timeZone: "Asia/Riyadh", ...opts });
      },
      setLang,
    };
  }, [lang, setLang]);
}

/** The switch: shows the other language's name, so it reads "English" in Arabic and "عربي" in English. */
export function LangSwitch({ className = "" }: { className?: string }) {
  const { lang, setLang } = useT();
  const next: Lang = lang === "ar" ? "en" : "ar";
  return (
    <button
      className={`lang-switch ${className}`}
      onClick={() => setLang(next)}
      lang={next}
      title={next === "en" ? "Switch to English" : "التحويل إلى العربية"}
      aria-label={next === "en" ? "Switch to English" : "التحويل إلى العربية"}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" />
      </svg>
      {next === "en" ? "English" : "عربي"}
    </button>
  );
}
