"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { chatApi } from "./chat-service";
import type {
  ChatAccountPresence,
  ChatPresenceStatus,
  ChatWsEventPayload,
} from "./types";

export function formatPresenceLastSeen(
  lastSeenAt: string | null | undefined,
  locale: "en" | "vi",
  lastSeenPrefix: string,
): string | null {
  if (!lastSeenAt) {
    return null;
  }
  const date = new Date(lastSeenAt);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  const formattedTime = new Intl.DateTimeFormat(
    locale === "vi" ? "vi-VN" : "en-US",
    {
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "2-digit",
    },
  ).format(date);
  return `${lastSeenPrefix}: ${formattedTime}`;
}

export function useChatPresence(
  accountIds: string[],
  enabled = true,
) {
  const [presenceByAccountId, setPresenceByAccountId] = useState<
    Record<string, ChatAccountPresence>
  >({});

  const normalizedKey = useMemo(() => {
    const uniqueSorted = Array.from(
      new Set(accountIds.filter((accountId) => Boolean(accountId))),
    ).sort();
    return uniqueSorted.join(",");
  }, [accountIds]);

  useEffect(() => {
    if (!enabled || !normalizedKey) {
      return;
    }
    const targetAccountIds = normalizedKey.split(",");
    let cancelled = false;
    void chatApi
      .getAccountPresence(targetAccountIds)
      .then((entries) => {
        if (cancelled) return;
        const nextMap: Record<string, ChatAccountPresence> = {};
        for (const entry of entries) {
          nextMap[entry.accountId] = entry;
        }
        setPresenceByAccountId((previous) => ({ ...previous, ...nextMap }));
      })
      .catch(() => {
        // Presence fetch failure should not disrupt Group Chat rendering
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, normalizedKey]);

  const applyPresenceEvent = useCallback((event: ChatWsEventPayload) => {
    if (event.eventType !== "PRESENCE_UPDATED" || !event.data) {
      return;
    }
    const accountId =
      typeof event.data.accountId === "string" ? event.data.accountId : null;
    const status = event.data.status as ChatPresenceStatus | undefined;
    const lastSeenAt =
      typeof event.data.lastSeenAt === "string" ? event.data.lastSeenAt : null;

    if (
      !accountId ||
      (status !== "ONLINE" && status !== "OFFLINE" && status !== "UNAVAILABLE")
    ) {
      return;
    }

    setPresenceByAccountId((previous) => ({
      ...previous,
      [accountId]: {
        accountId,
        status,
        lastSeenAt,
      },
    }));
  }, []);

  return {
    presenceByAccountId,
    applyPresenceEvent,
  };
}
