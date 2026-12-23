"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { authApi, getAccessToken, setAccessTokenStorage, type Profile } from "./auth-api";

interface AuthContextValue {
  accessToken: string | null;
  profile: Profile | null;
  loading: boolean;
  loginWithDemoAccount: (emailOrAccountId: { email?: string; accountId?: string }) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const existingToken = getAccessToken();
      if (!existingToken) {
        if (!cancelled) setLoading(false);
        return;
      }
      try {
        const currentProfile = await authApi.getProfile(existingToken);
        if (!cancelled) {
          setAccessToken(existingToken);
          setProfile(currentProfile);
        }
      } catch {
        setAccessTokenStorage(null);
        if (!cancelled) {
          setAccessToken(null);
          setProfile(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const handleSessionExpired = () => {
      setAccessTokenStorage(null);
      setAccessToken(null);
      setProfile(null);
      router.replace("/login");
    };
    window.addEventListener("project-go:session-expired", handleSessionExpired);
    return () => window.removeEventListener("project-go:session-expired", handleSessionExpired);
  }, [router]);

  const loginWithDemoAccount = useCallback(async (emailOrAccountId: { email?: string; accountId?: string }) => {
    const loginResponse = await authApi.login(emailOrAccountId);
    setAccessTokenStorage(loginResponse.accessToken);
    setAccessToken(loginResponse.accessToken);
    setProfile(loginResponse.account);
  }, []);

  const logout = useCallback(async () => {
    setAccessTokenStorage(null);
    setAccessToken(null);
    setProfile(null);
    router.replace("/login");
  }, [router]);

  const value = useMemo<AuthContextValue>(
    () => ({
      accessToken,
      profile,
      loading,
      loginWithDemoAccount,
      logout,
    }),
    [accessToken, profile, loading, loginWithDemoAccount, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
}
