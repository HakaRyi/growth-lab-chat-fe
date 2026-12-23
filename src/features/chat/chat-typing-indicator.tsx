"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import type { TypingParticipant } from "./use-chat-typing";

export function ChatTypingIndicator({
  typingUsers,
  fallbackName,
}: {
  typingUsers: TypingParticipant[];
  fallbackName: string;
}) {
  const { t } = useI18n();
  const prefersReducedMotion = Boolean(useReducedMotion());

  const resolvedNames = typingUsers.map(
    (participant) => participant.displayName?.trim() || fallbackName,
  );

  let labelText = "";
  if (resolvedNames.length === 1) {
    labelText = t("chat.typing.one").replace("{name}", resolvedNames[0]);
  } else if (resolvedNames.length === 2) {
    labelText = t("chat.typing.two")
      .replace("{first}", resolvedNames[0])
      .replace("{second}", resolvedNames[1]);
  } else if (resolvedNames.length > 2) {
    labelText = t("chat.typing.many")
      .replace("{first}", resolvedNames[0])
      .replace("{second}", resolvedNames[1])
      .replace("{count}", String(resolvedNames.length - 2));
  }

  return (
    <AnimatePresence initial={false}>
      {resolvedNames.length > 0 ? (
        <motion.div
          key="typing-indicator"
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
          animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
          transition={{ duration: 0.16, ease: "easeOut" }}
          aria-live="polite"
          className="flex items-center gap-2 border-t border-default/60 bg-surface/90 px-4 py-1.5 text-xs text-secondary sm:px-6"
        >
          <span className="inline-flex items-center gap-1" aria-hidden="true">
            {[0, 1, 2].map((dotIndex) => (
              <motion.span
                key={dotIndex}
                className="size-1.5 rounded-full bg-brand"
                animate={
                  prefersReducedMotion
                    ? undefined
                    : { y: [0, -3.5, 0], opacity: [0.45, 1, 0.45] }
                }
                transition={
                  prefersReducedMotion
                    ? undefined
                    : {
                        duration: 0.9,
                        repeat: Infinity,
                        delay: dotIndex * 0.16,
                        ease: "easeInOut",
                      }
                }
              />
            ))}
          </span>
          <span className="truncate font-medium text-secondary">
            {labelText}
          </span>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
