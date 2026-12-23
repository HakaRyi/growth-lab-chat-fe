"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MessageSquare, UserCheck } from "lucide-react";
import { authApi, type Profile } from "@/src/features/auth/auth-api";
import { useAuth } from "@/src/features/auth/auth-provider";
import { Button } from "@/src/components/ui/button";

export default function LoginPage() {
  const router = useRouter();
  const { profile, loginWithDemoAccount } = useAuth();
  const [demoAccounts, setDemoAccounts] = useState<Profile[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(true);
  const [signingInEmail, setSigningInEmail] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      router.replace("/chat");
    }
  }, [profile, router]);

  useEffect(() => {
    void (async () => {
      try {
        const accounts = await authApi.listDemoAccounts();
        setDemoAccounts(accounts);
      } catch {
        setErrorMessage("Cannot reach growth-lab-chat-be (http://localhost:8080). Make sure the backend is running.");
      } finally {
        setLoadingAccounts(false);
      }
    })();
  }, []);

  async function handleDemoSignIn(email: string) {
    setSigningInEmail(email);
    setErrorMessage(null);
    try {
      await loginWithDemoAccount({ email });
      router.replace("/chat");
    } catch {
      setErrorMessage("Sign in failed. Please check the backend server.");
    } finally {
      setSigningInEmail(null);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-6">
      <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-white">
            <MessageSquare className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-text-primary">Growth Lab Chat</h1>
            <p className="text-xs text-text-secondary">Choose a demo account to enter the standalone Chat workspace</p>
          </div>
        </div>

        {errorMessage && (
          <div className="mb-4 rounded-lg border border-danger/30 bg-danger/10 p-3 text-xs text-danger">
            {errorMessage}
          </div>
        )}

        {loadingAccounts ? (
          <p className="text-sm text-text-secondary">Loading demo accounts...</p>
        ) : (
          <div className="space-y-2.5">
            {demoAccounts.map((account) => (
              <Button
                key={account.accountId}
                variant="secondary"
                className="flex h-auto w-full items-center justify-between px-4 py-3 text-left"
                disabled={signingInEmail !== null}
                onClick={() => void handleDemoSignIn(account.email)}
              >
                <div>
                  <div className="text-sm font-medium text-text-primary">{account.displayName}</div>
                  <div className="text-xs text-text-secondary">{account.email}</div>
                </div>
                <UserCheck className="h-4 w-4 text-text-secondary" />
              </Button>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
