"use client";

import { useI18n } from "@/src/components/providers/i18n-provider";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "./auth-provider";

export function OAuthCallbackClient({ token }: { token?: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const { loginWithAccessToken } = useAuth();
  useEffect(() => { if (!token) { router.replace("/login?oauth=failed"); return; } void loginWithAccessToken(token).then(() => router.replace("/overview")).catch(() => router.replace("/login?oauth=failed")); }, [loginWithAccessToken, router, token]);
  return <p className="mt-8 text-center text-sm text-secondary">{t("auth.pleaseWait")}</p>;
}
