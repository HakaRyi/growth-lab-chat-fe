"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { useAuth } from "@/src/features/auth/auth-provider";
import { ChatDocumentReaderModal } from "@/src/features/chat/chat-document-reader-modal";

function ChatDocumentViewerContent() {
  const { t } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { loading, profile } = useAuth();

  const roomId = searchParams.get("roomId")?.trim() ?? "";
  const attachmentId = searchParams.get("attachmentId")?.trim() ?? "";
  const filename = searchParams.get("filename")?.trim() || "document";
  const contentType =
    searchParams.get("contentType")?.trim() || "application/octet-stream";
  const parsedSize = Number(searchParams.get("sizeBytes") ?? "0");
  const sizeBytes = Number.isFinite(parsedSize) && parsedSize > 0 ? parsedSize : 0;

  useEffect(() => {
    if (!loading && !profile) {
      router.replace("/login");
    }
  }, [loading, profile, router]);

  if (loading || !profile) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-canvas text-secondary">
        <Loader2 className="size-6 animate-spin" aria-hidden="true" />
      </div>
    );
  }

  if (!roomId || !attachmentId) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center gap-3 bg-canvas p-6 text-center">
        <p className="text-sm text-secondary">
          {t("chat.attachments.previewFailed")}
        </p>
        <Link
          href="/chat"
          className="focus-ring rounded-control border border-default bg-surface px-4 py-2 text-xs font-medium text-primary hover:bg-subtle"
        >
          {t("chat.hub.backToHub")}
        </Link>
      </div>
    );
  }

  function handleCloseWindow() {
    window.close();
    router.push(`/chat/${encodeURIComponent(roomId)}`);
  }

  return (
    <ChatDocumentReaderModal
      roomId={roomId}
      item={{
        attachmentId,
        filename,
        contentType,
        sizeBytes,
      }}
      onClose={handleCloseWindow}
      mode="page"
    />
  );
}

export default function ChatDocumentViewerPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen w-screen items-center justify-center bg-canvas text-secondary">
          <Loader2 className="size-6 animate-spin" aria-hidden="true" />
        </div>
      }
    >
      <ChatDocumentViewerContent />
    </Suspense>
  );
}
