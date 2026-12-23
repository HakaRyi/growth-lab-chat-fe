// Lucian UX/UI Prompt #477 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#477
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/src/lib/utils";
import { normalizeMessageReactionEmoji } from "./chat-reaction-picker";
import type { ChatMessageReactionCounts } from "./types";

interface NormalizedReactionBadge {
  emoji: string;
  count: number;
}

export function ChatReactionBadges({
  messageId,
  reactionCounts,
  myReaction,
  align,
  onToggleReaction,
}: {
  messageId: string;
  reactionCounts: ChatMessageReactionCounts | undefined;
  myReaction: string | null | undefined;
  align: "left" | "right";
  onToggleReaction: (emoji: string) => void;
}) {
  const normalizedMyReaction = normalizeMessageReactionEmoji(myReaction);

  const normalizedBadges = useMemo<NormalizedReactionBadge[]>(() => {
    if (!reactionCounts) return [];
    const mergedCounts = new Map<string, number>();
    for (const [rawReactionKey, rawCount] of Object.entries(reactionCounts)) {
      if (typeof rawCount !== "number" || rawCount <= 0) continue;
      const normalizedEmoji = normalizeMessageReactionEmoji(rawReactionKey);
      if (!normalizedEmoji) continue;
      mergedCounts.set(
        normalizedEmoji,
        (mergedCounts.get(normalizedEmoji) ?? 0) + rawCount,
      );
    }
    return Array.from(mergedCounts.entries()).map(([emoji, count]) => ({
      emoji,
      count,
    }));
  }, [reactionCounts]);

  const previousCountsRef = useRef<Map<string, number>>(new Map());
  const [bumpedEmoji, setBumpedEmoji] = useState<string | null>(null);

  useEffect(() => {
    const previousCounts = previousCountsRef.current;
    let newlyBumpedEmoji: string | null = null;
    const nextSnapshot = new Map<string, number>();

    for (const badge of normalizedBadges) {
      nextSnapshot.set(badge.emoji, badge.count);
      const oldCount = previousCounts.get(badge.emoji) ?? 0;
      if (oldCount > 0 && badge.count > oldCount) {
        newlyBumpedEmoji = badge.emoji;
      }
    }
    previousCountsRef.current = nextSnapshot;

    if (!newlyBumpedEmoji) return;
    let clearTimer: number | null = null;
    const frameId = window.requestAnimationFrame(() => {
      setBumpedEmoji(newlyBumpedEmoji);
      clearTimer = window.setTimeout(() => {
        setBumpedEmoji((current) =>
          current === newlyBumpedEmoji ? null : current,
        );
      }, 480);
    });
    return () => {
      window.cancelAnimationFrame(frameId);
      if (clearTimer !== null) {
        window.clearTimeout(clearTimer);
      }
    };
  }, [normalizedBadges]);

  if (normalizedBadges.length === 0) {
    return null;
  }

  return (
    <div
      data-reaction-bar-for={messageId}
      className={cn(
        "mt-1 flex flex-wrap gap-1",
        align === "right" && "justify-end",
      )}
    >
      {normalizedBadges.map((badge) => {
        const isMine = normalizedMyReaction === badge.emoji;
        const isBumped = bumpedEmoji === badge.emoji;
        return (
          <button
            key={badge.emoji}
            type="button"
            aria-label={`${badge.emoji} ${badge.count}`}
            aria-pressed={isMine}
            onClick={() => onToggleReaction(badge.emoji)}
            className={cn(
              "focus-ring u477-badge inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium transition-colors",
              isBumped && "is-bump",
              isMine
                ? "border-brand-soft bg-brand-soft text-brand-strong"
                : "border-default bg-surface text-secondary hover:bg-subtle",
            )}
          >
            <span>{badge.emoji}</span>
            <span>{badge.count}</span>
          </button>
        );
      })}
    </div>
  );
}
