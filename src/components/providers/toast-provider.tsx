"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { CheckCircle2, X } from "lucide-react";
import { cn } from "@/src/lib/utils";
import { useI18n } from "./i18n-provider";

interface ToastItem {
  id: number;
  title: string;
  description?: string;
  tone?: "success" | "danger";
}

interface ToastContextValue {
  toast: (toast: Omit<ToastItem, "id">) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const { t } = useI18n();

  const dismiss = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (item: Omit<ToastItem, "id">) => {
      const id = Date.now() + Math.random();
      setItems((current) => [...current.slice(-2), { ...item, id }]);
      window.setTimeout(() => dismiss(id), 4000);
    },
    [dismiss],
  );

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="fixed bottom-4 right-4 z-[100] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2"
        aria-live="polite"
        aria-atomic="false"
      >
        {items.map((item) => (
          <div
            key={item.id}
            role="status"
            className={cn(
              "flex gap-3 rounded-card border bg-surface p-4 shadow-elevated",
              item.tone === "danger" ? "border-danger" : "border-default",
            )}
          >
            <CheckCircle2
              className={cn(
                "mt-0.5 size-5 shrink-0",
                item.tone === "danger" ? "text-danger" : "text-success",
              )}
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-primary">{item.title}</p>
              {item.description ? (
                <p className="mt-1 text-sm text-secondary">{item.description}</p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              className="focus-ring -m-1 rounded-control p-1 text-secondary hover:bg-subtle hover:text-primary"
              aria-label={t("common.close")}
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside ToastProvider");
  return context;
}

