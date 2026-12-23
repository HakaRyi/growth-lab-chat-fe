"use client";

import dynamic from "next/dynamic";
import type { EmojiClickData } from "emoji-picker-react";
import { useEffect, useRef, type RefObject } from "react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { useTheme } from "@/src/components/providers/theme-provider";
import { Skeleton } from "@/src/components/ui/skeleton";

const EmojiPicker = dynamic(() => import("emoji-picker-react"), {
  ssr: false,
  loading: () => (
    <div className="space-y-2 p-3">
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  ),
});

export function ChatEmojiPicker({
  open,
  triggerRef,
  onSelect,
  onClose,
}: {
  open: boolean;
  triggerRef: RefObject<HTMLButtonElement | null>;
  onSelect: (emoji: string) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { resolvedTheme } = useTheme();
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    function handleMouseDown(event: MouseEvent) {
      const target = event.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      onClose();
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose, triggerRef]);

  if (!open) return null;

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label={t("chat.emoji.openPicker")}
      className="absolute bottom-full left-0 z-30 mb-2 w-[min(340px,calc(100vw-2rem))] overflow-hidden rounded-modal border border-default bg-surface shadow-elevated"
    >
      <EmojiPicker
        theme={resolvedTheme === "dark" ? "dark" : "light"}
        emojiStyle="native"
        lazyLoadEmojis
        skinTonesDisabled={false}
        previewConfig={{ showPreview: false }}
        searchPlaceholder={t("chat.emoji.searchPlaceholder")}
        width="100%"
        height={380}
        onEmojiClick={(emojiData: EmojiClickData) => {
          onSelect(emojiData.emoji);
        }}
      />
    </div>
  );
}
