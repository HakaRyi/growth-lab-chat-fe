"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ChatTypingEventData, ChatWsEventPayload } from "./types";

const TYPING_SEND_THROTTLE_MS = 2_000;
const TYPING_IDLE_STOP_MS = 3_000;
const TYPING_DISPLAY_TTL_MS = 5_000;

export interface TypingParticipant {
  accountId: string;
  displayName: string | null;
}

export function useChatTyping({
  roomId,
  currentAccountId,
  enabled,
  sendTyping,
}: {
  roomId: string;
  currentAccountId: string | null | undefined;
  enabled: boolean;
  sendTyping: (typing: boolean) => void;
}) {
  const [typingState, setTypingState] = useState<{
    roomId: string;
    participants: TypingParticipant[];
  }>({ roomId, participants: [] });

  const lastSentStartedAtRef = useRef<number>(0);
  const isSelfTypingRef = useRef<boolean>(false);
  const idleStopTimerRef = useRef<number | null>(null);
  const participantTimersRef = useRef<Map<string, number>>(new Map());
  const sendTypingRef = useRef(sendTyping);

  useEffect(() => {
    sendTypingRef.current = sendTyping;
  }, [sendTyping]);

  const clearAllTimers = useCallback(() => {
    if (idleStopTimerRef.current !== null) {
      window.clearTimeout(idleStopTimerRef.current);
      idleStopTimerRef.current = null;
    }
    for (const timerId of participantTimersRef.current.values()) {
      window.clearTimeout(timerId);
    }
    participantTimersRef.current.clear();
  }, []);

  useEffect(() => {
    isSelfTypingRef.current = false;
    lastSentStartedAtRef.current = 0;
    return () => {
      if (isSelfTypingRef.current) {
        sendTypingRef.current(false);
        isSelfTypingRef.current = false;
      }
      clearAllTimers();
    };
  }, [clearAllTimers, roomId]);

  const clearTypingUser = useCallback(
    (accountId: string | null | undefined) => {
      if (!accountId) return;
      const existingTimer = participantTimersRef.current.get(accountId);
      if (existingTimer !== undefined) {
        window.clearTimeout(existingTimer);
        participantTimersRef.current.delete(accountId);
      }
      setTypingState((current) => {
        if (current.roomId !== roomId) {
          return { roomId, participants: [] };
        }
        const remaining = current.participants.filter(
          (participant) => participant.accountId !== accountId,
        );
        return remaining.length === current.participants.length
          ? current
          : { roomId, participants: remaining };
      });
    },
    [roomId],
  );

  const handleTypingEvent = useCallback(
    (eventPayload: ChatWsEventPayload) => {
      if (
        eventPayload.eventType !== "TYPING_STARTED" &&
        eventPayload.eventType !== "TYPING_STOPPED"
      ) {
        return;
      }
      const typingData = eventPayload.data as unknown as ChatTypingEventData | null;
      const targetRoomId = typingData?.roomId ?? eventPayload.roomId;
      if (!typingData?.accountId || targetRoomId !== roomId) {
        return;
      }
      if (currentAccountId && typingData.accountId === currentAccountId) {
        return;
      }

      const isTyping =
        eventPayload.eventType === "TYPING_STARTED" && typingData.typing !== false;
      if (!isTyping) {
        clearTypingUser(typingData.accountId);
        return;
      }

      const existingTimer = participantTimersRef.current.get(typingData.accountId);
      if (existingTimer !== undefined) {
        window.clearTimeout(existingTimer);
      }
      const timeoutId = window.setTimeout(() => {
        participantTimersRef.current.delete(typingData.accountId);
        clearTypingUser(typingData.accountId);
      }, TYPING_DISPLAY_TTL_MS);
      participantTimersRef.current.set(typingData.accountId, timeoutId);

      setTypingState((current) => {
        const baseParticipants =
          current.roomId === roomId ? current.participants : [];
        const existingIndex = baseParticipants.findIndex(
          (participant) => participant.accountId === typingData.accountId,
        );
        if (existingIndex >= 0) {
          const nextParticipants = [...baseParticipants];
          nextParticipants[existingIndex] = {
            accountId: typingData.accountId,
            displayName:
              typingData.displayName ?? baseParticipants[existingIndex].displayName,
          };
          return { roomId, participants: nextParticipants };
        }
        return {
          roomId,
          participants: [
            ...baseParticipants,
            {
              accountId: typingData.accountId,
              displayName: typingData.displayName ?? null,
            },
          ],
        };
      });
    },
    [clearTypingUser, currentAccountId, roomId],
  );

  const stopTyping = useCallback(() => {
    if (idleStopTimerRef.current !== null) {
      window.clearTimeout(idleStopTimerRef.current);
      idleStopTimerRef.current = null;
    }
    if (isSelfTypingRef.current) {
      isSelfTypingRef.current = false;
      lastSentStartedAtRef.current = 0;
      sendTypingRef.current(false);
    }
  }, []);

  const notifyTyping = useCallback(() => {
    if (!enabled) {
      return;
    }
    const nowMs = Date.now();
    if (
      !isSelfTypingRef.current ||
      nowMs - lastSentStartedAtRef.current >= TYPING_SEND_THROTTLE_MS
    ) {
      isSelfTypingRef.current = true;
      lastSentStartedAtRef.current = nowMs;
      sendTypingRef.current(true);
    }

    if (idleStopTimerRef.current !== null) {
      window.clearTimeout(idleStopTimerRef.current);
    }
    idleStopTimerRef.current = window.setTimeout(() => {
      idleStopTimerRef.current = null;
      if (isSelfTypingRef.current) {
        isSelfTypingRef.current = false;
        lastSentStartedAtRef.current = 0;
        sendTypingRef.current(false);
      }
    }, TYPING_IDLE_STOP_MS);
  }, [enabled]);

  const typingUsers =
    enabled && typingState.roomId === roomId ? typingState.participants : [];

  return {
    typingUsers,
    handleTypingEvent,
    clearTypingUser,
    notifyTyping,
    stopTyping,
  };
}
