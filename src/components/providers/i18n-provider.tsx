"use client";

import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { messages, type Locale, type TranslationKey } from "@/src/lib/i18n/messages";

interface I18nContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: TranslationKey) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const locale = useSyncExternalStore(
    (onChange) => {
      window.addEventListener("storage", onChange);
      window.addEventListener("project-go-locale-change", onChange);
      return () => {
        window.removeEventListener("storage", onChange);
        window.removeEventListener("project-go-locale-change", onChange);
      };
    },
    () => localStorage.getItem("project-go-locale") === "en" ? "en" : "vi",
    () => "vi" as Locale,
  );

  useEffect(() => { document.documentElement.lang = locale; }, [locale]);

  const value = useMemo<I18nContextValue>(() => ({
    locale,
    setLocale: (nextLocale) => {
      localStorage.setItem("project-go-locale", nextLocale);
      window.dispatchEvent(new Event("project-go-locale-change"));
    },
    t: (key) => messages[locale][key],
  }), [locale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const context = useContext(I18nContext);
  if (!context) throw new Error("useI18n must be used inside I18nProvider");
  return context;
}
