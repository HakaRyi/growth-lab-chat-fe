"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, MessageSquare, Moon, Sun } from "lucide-react";
import { useAuth } from "@/src/features/auth/auth-provider";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { useTheme } from "@/src/components/providers/theme-provider";
import { ProjectDirectoryProvider } from "@/src/features/projects/project-directory-provider";
import { ChatMessageToastHost } from "@/src/features/chat/chat-message-toast-host";
import { Button } from "@/src/components/ui/button";

export default function ChatWorkspaceLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { profile, loading, logout } = useAuth();
  const { locale, setLocale } = useI18n();
  const { resolvedTheme, setTheme } = useTheme();

  useEffect(() => {
    if (!loading && !profile) {
      router.replace("/login");
    }
  }, [loading, profile, router]);

  if (loading || !profile) {
    return (
      <div className="flex h-screen items-center justify-center bg-canvas text-sm text-text-secondary">
        Loading chat workspace...
      </div>
    );
  }

  return (
    <ProjectDirectoryProvider>
      <div className="flex h-screen flex-col overflow-hidden bg-canvas">
        <header className="flex h-12 shrink-0 items-center justify-between border-b border-border bg-surface px-4">
          <Link href="/chat" className="flex items-center gap-2 text-sm font-semibold text-text-primary">
            <MessageSquare className="h-4 w-4 text-accent" />
            <span>Growth Lab Chat</span>
          </Link>

          <div className="flex items-center gap-2">
            <Button
              variant="subtle"
              size="sm"
              onClick={() => setLocale(locale === "vi" ? "en" : "vi")}
              aria-label="Toggle language"
            >
              {locale.toUpperCase()}
            </Button>
            <Button
              variant="subtle"
              size="sm"
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
              aria-label="Toggle theme"
            >
              {resolvedTheme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            <span className="hidden text-xs text-text-secondary sm:inline">{profile.displayName}</span>
            <Button variant="subtle" size="sm" onClick={() => void logout()} aria-label="Sign out">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-hidden">{children}</main>
        <ChatMessageToastHost />
      </div>
    </ProjectDirectoryProvider>
  );
}
