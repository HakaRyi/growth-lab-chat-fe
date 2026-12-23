"use client";

import { useI18n } from "@/src/components/providers/i18n-provider";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { authApi, type AuthResponse, type LoginResult, type Profile } from "./auth-api";

interface AuthContextValue {
  accessToken: string | null;
  profile: Profile | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<LoginResult>;
  completeMfa: (challengeToken: string, code: string) => Promise<void>;
  loginWithAccessToken: (token: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<boolean>;
  updateProfile: (body: { displayName?: string; avatarUrl?: string }) => Promise<Profile>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  logoutAllSessions: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const TOKEN_KEY = "project-go-access-token";

function saveSession(result: AuthResponse) {
  sessionStorage.setItem(TOKEN_KEY, result.accessToken);
  return result.accessToken;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (token: string) => {
    const result = await authApi.getProfile(token);
    setProfile(result);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const result = await authApi.refresh();
      const token = saveSession(result);
      setAccessToken(token);
      await loadProfile(token);
      return true;
    } catch {
      sessionStorage.removeItem(TOKEN_KEY);
      setAccessToken(null);
      setProfile(null);
      return false;
    }
  }, [loadProfile]);

  useEffect(() => {
    const existing = sessionStorage.getItem(TOKEN_KEY);
    void (async () => {
      try {
        if (existing) { setAccessToken(existing); await loadProfile(existing); }
        else await refresh();
      } catch { await refresh(); }
      finally { setLoading(false); }
    })();
  }, [loadProfile, refresh]);

  useEffect(() => {
    const expireSession = () => {
      sessionStorage.removeItem(TOKEN_KEY);
      setAccessToken(null);
      setProfile(null);
      router.replace(`/login?next=${encodeURIComponent(window.location.pathname)}`);
    };
    window.addEventListener("project-go:session-expired", expireSession);
    return () => window.removeEventListener("project-go:session-expired", expireSession);
  }, [router]);

  useEffect(() => {
    if (!accessToken) return;
    let timer: number | undefined;
    try {
      const payload = JSON.parse(atob(accessToken.split(".")[1])) as { exp?: number };
      const expiresAt = typeof payload.exp === "number" ? payload.exp * 1000 : Date.now() + 14 * 60 * 1000;
      const refreshIn = Math.max(expiresAt - Date.now() - 5_000, 1_000);
      timer = window.setTimeout(() => { void refresh(); }, refreshIn);
    } catch {
      timer = window.setTimeout(() => { void refresh(); }, 60_000);
    }
    return () => { if (timer !== undefined) window.clearTimeout(timer); };
  }, [accessToken, refresh]);

  const login = useCallback(async (email: string, password: string) => {
    const result = await authApi.login({ email, password });
    if ("mfaRequired" in result) return result;
    const token = saveSession(result); setAccessToken(token); await loadProfile(token); return result;
  }, [loadProfile]);

  const completeMfa = useCallback(async (challengeToken: string, code: string) => {
    const result = await authApi.completeMfa(challengeToken, code);
    const token = saveSession(result); setAccessToken(token); await loadProfile(token);
  }, [loadProfile]);

  const loginWithAccessToken = useCallback(async (token: string) => {
    sessionStorage.setItem(TOKEN_KEY, token);
    setAccessToken(token);
    await loadProfile(token);
  }, [loadProfile]);

  const logout = useCallback(async () => {
    try { await authApi.logout(); } finally {
      sessionStorage.removeItem(TOKEN_KEY);
      setAccessToken(null);
      setProfile(null);
    }
  }, []);

  const logoutAllSessions = useCallback(async () => {
    if (!accessToken) return;
    await authApi.logoutAllSessions(accessToken);
    sessionStorage.removeItem(TOKEN_KEY);
    setAccessToken(null);
    setProfile(null);
  }, [accessToken]);

  const updateProfile = useCallback(async (body: { displayName?: string; avatarUrl?: string }) => {
    if (!accessToken) throw new Error("Authentication required");
    const result = await authApi.updateProfile(accessToken, body);
    setProfile(result);
    return result;
  }, [accessToken]);

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    if (!accessToken) throw new Error("Authentication required");
    await authApi.changePassword(accessToken, currentPassword, newPassword);
  }, [accessToken]);

  const value = useMemo(() => ({ accessToken, profile, loading, login, completeMfa, loginWithAccessToken, logout, logoutAllSessions, refresh, updateProfile, changePassword }), [accessToken, profile, loading, login, completeMfa, loginWithAccessToken, logout, logoutAllSessions, refresh, updateProfile, changePassword]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const { accessToken, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  useEffect(() => { if (!loading && !accessToken) router.replace(`/login?next=${encodeURIComponent(pathname)}`); }, [accessToken, loading, pathname, router]);
  if (loading || !accessToken) return <div className="grid min-h-dvh place-items-center bg-canvas text-secondary">{t("auth.loadingSession")}</div>;
  return children;
}
