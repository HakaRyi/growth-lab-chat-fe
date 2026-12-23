"use client";

import { useI18n } from "@/src/components/providers/i18n-provider";
import { cn } from "@/src/lib/utils";

export function LanguageToggle() {
  const { locale, setLocale, t } = useI18n();

  return (
    <div
      role="group"
      aria-label={t("language.label")}
      className="inline-flex h-8 items-center rounded-full border border-default bg-subtle p-0.5 text-xs font-semibold shadow-xs"
    >
      <button
        type="button"
        onClick={() => setLocale("vi")}
        className={cn(
          "flex h-7 items-center rounded-full px-2.5 transition-all duration-200 focus-ring cursor-pointer",
          locale === "vi"
            ? "bg-surface font-bold text-primary shadow-xs"
            : "text-secondary hover:text-primary"
        )}
        aria-pressed={locale === "vi"}
      >
        <span>VI</span>
      </button>
      <button
        type="button"
        onClick={() => setLocale("en")}
        className={cn(
          "flex h-7 items-center rounded-full px-2.5 transition-all duration-200 focus-ring cursor-pointer",
          locale === "en"
            ? "bg-surface font-bold text-primary shadow-xs"
            : "text-secondary hover:text-primary"
        )}
        aria-pressed={locale === "en"}
      >
        <span>EN</span>
      </button>
    </div>
  );
}
