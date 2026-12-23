"use client";

import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { I18nProvider } from "./i18n-provider";
import { ThemeProvider } from "./theme-provider";
import { ToastProvider } from "./toast-provider";
import { AuthProvider } from "@/src/features/auth/auth-provider";

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <I18nProvider>
        <AuthProvider>
        <TooltipPrimitive.Provider delayDuration={350}>
          <ToastProvider>{children}</ToastProvider>
        </TooltipPrimitive.Provider>
        </AuthProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}

