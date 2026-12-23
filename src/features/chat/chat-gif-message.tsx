"use client";

import { ImageOff, RotateCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { cn } from "@/src/lib/utils";
import type { ChatMessageGif, MessageDeliveryStatus } from "./types";

const MAX_GIF_DISPLAY_PX = 280;
const MAX_AUTO_RETRIES = 3;
const RETRY_BASE_DELAY_MS = 700;

function buildRetryImageUrl(url: string, attemptCount: number): string {
  if (attemptCount <= 0) {
    return url;
  }
  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}retry=${attemptCount}`;
}

export function ChatGifMessage({
  gif,
  deliveryStatus,
  onOpenLightbox,
}: {
  gif: ChatMessageGif;
  deliveryStatus?: MessageDeliveryStatus;
  onOpenLightbox?: () => void;
}) {
  const { t } = useI18n();
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [manualReloadCount, setManualReloadCount] = useState(0);
  const [failed, setFailed] = useState(false);
  const retryTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
      }
    };
  }, []);

  const safeWidth = gif.width > 0 ? gif.width : 200;
  const safeHeight = gif.height > 0 ? gif.height : 200;
  const scale = Math.min(1, MAX_GIF_DISPLAY_PX / safeWidth, MAX_GIF_DISPLAY_PX / safeHeight);
  const displayWidth = Math.max(120, Math.round(safeWidth * scale));
  const displayHeight = Math.max(90, Math.round(safeHeight * scale));
  const isSending = deliveryStatus === "sending";
  const accessibleLabel = gif.title ? `${t("chat.gif.viewGif")}: ${gif.title}` : t("chat.gif.viewGif");

  const totalAttemptCount = manualReloadCount * (MAX_AUTO_RETRIES + 1) + retryAttempt;
  const imageSrc = buildRetryImageUrl(gif.url, totalAttemptCount);

  function clearScheduledRetry() {
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }

  function handleImageError() {
    clearScheduledRetry();
    if (retryAttempt < MAX_AUTO_RETRIES) {
      const delayMs = RETRY_BASE_DELAY_MS * (retryAttempt + 1);
      retryTimerRef.current = window.setTimeout(() => {
        retryTimerRef.current = null;
        setRetryAttempt((previous) => previous + 1);
      }, delayMs);
      return;
    }
    setFailed(true);
  }

  function handleManualRetry() {
    clearScheduledRetry();
    setFailed(false);
    setRetryAttempt(0);
    setManualReloadCount((previous) => previous + 1);
  }

  if (failed) {
    return (
      <div
        style={{ width: displayWidth, height: Math.min(displayHeight, 160) }}
        className="flex max-w-full flex-col items-center justify-center gap-1.5 rounded-card border border-default bg-canvas px-3 text-center"
      >
        <ImageOff className="size-5 text-muted" aria-hidden="true" />
        <span className="text-xs text-muted">{t("chat.attachments.loadFailed")}</span>
        <button
          type="button"
          onClick={handleManualRetry}
          className="focus-ring inline-flex items-center gap-1 rounded-control border border-default bg-surface px-2 py-0.5 text-[11px] font-medium text-primary transition-colors hover:bg-subtle"
        >
          <RotateCw className="size-3" aria-hidden="true" />
          <span>{t("chat.gif.retry")}</span>
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpenLightbox}
      disabled={!onOpenLightbox}
      aria-label={accessibleLabel}
      style={{
        width: displayWidth,
        aspectRatio: `${safeWidth} / ${safeHeight}`,
      }}
      className={cn(
        "focus-ring group relative block max-w-full overflow-hidden rounded-card border border-default bg-canvas",
        onOpenLightbox ? "cursor-zoom-in" : "cursor-default",
        isSending && "opacity-70",
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        key={`${gif.gifId}-${totalAttemptCount}`}
        src={imageSrc}
        alt={gif.title ?? "GIF"}
        loading="lazy"
        onError={handleImageError}
        className="size-full object-cover"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-1.5 left-1.5 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-white"
      >
        GIF
      </span>
    </button>
  );
}
