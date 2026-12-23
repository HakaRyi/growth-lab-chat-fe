"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/src/features/auth/auth-provider";
import {
  CHAT_DM_ROOMS_CHANGED_EVENT,
  chatApi,
} from "./chat-service";
import type { DirectMessageRoom } from "./types";

export function useDirectMessageRooms() {
  const { accessToken, profile } = useAuth();
  const [rooms, setRooms] = useState<DirectMessageRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const loadRooms = useCallback(
    async (silent = false) => {
      await Promise.resolve();
      if (!accessToken || !profile?.accountId) {
        setRooms([]);
        setLoading(false);
        return;
      }
      if (!silent) {
        setLoading(true);
      }
      setError(null);
      try {
        const page = await chatApi.listDirectMessages(0, 50);
        setRooms(Array.isArray(page?.items) ? page.items : []);
      } catch (err) {
        if (!silent) {
          setError(err);
        }
      } finally {
        setLoading(false);
      }
    },
    [accessToken, profile?.accountId],
  );

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void loadRooms(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [loadRooms]);

  useEffect(() => {
    if (!accessToken || !profile?.accountId) return;

    const handleRefresh = () => {
      void loadRooms(true);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void loadRooms(true);
      }
    };

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadRooms(true);
      }
    }, 15_000);

    window.addEventListener(CHAT_DM_ROOMS_CHANGED_EVENT, handleRefresh);
    window.addEventListener("focus", handleRefresh);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener(CHAT_DM_ROOMS_CHANGED_EVENT, handleRefresh);
      window.removeEventListener("focus", handleRefresh);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [accessToken, profile?.accountId, loadRooms]);

  const totalUnread = useMemo(
    () => rooms.reduce((sum, room) => sum + Math.max(0, room.unreadCount ?? 0), 0),
    [rooms],
  );

  return {
    rooms,
    totalUnread,
    loading,
    error,
    reload: () => loadRooms(false),
  };
}
