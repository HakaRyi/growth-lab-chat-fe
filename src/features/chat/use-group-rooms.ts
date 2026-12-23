"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/src/features/auth/auth-provider";
import { CHAT_DM_ROOMS_CHANGED_EVENT } from "./chat-service";
import { CHAT_GROUPS_CHANGED_EVENT, groupChatApi } from "./group-chat-service";
import type { ChatRoomSummary } from "./group-types";

export function useGroupRooms(projectId: string | null, archived = false) {
  const { accessToken } = useAuth();
  const [rooms, setRooms] = useState<ChatRoomSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const reload = useCallback(async () => {
    if (!accessToken) {
      setRooms([]);
      setLoading(false);
      return;
    }
    try {
      const page = await groupChatApi.listGroups(projectId, {
        archived,
        page: 0,
        size: 50,
      });
      setRooms(Array.isArray(page.items) ? page.items : []);
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [accessToken, projectId, archived]);

  useEffect(() => {
    if (!accessToken) {
      return;
    }
    let cancelled = false;
    void groupChatApi
      .listGroups(projectId, { archived, page: 0, size: 50 })
      .then((page) => {
        if (!cancelled) {
          setRooms(Array.isArray(page.items) ? page.items : []);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [accessToken, projectId, archived]);

  useEffect(() => {
    if (!accessToken) return;
    const onChanged = () => {
      void reload();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void reload();
      }
    };
    window.addEventListener(CHAT_GROUPS_CHANGED_EVENT, onChanged);
    window.addEventListener(CHAT_DM_ROOMS_CHANGED_EVENT, onChanged);
    window.addEventListener("focus", onChanged);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener(CHAT_GROUPS_CHANGED_EVENT, onChanged);
      window.removeEventListener(CHAT_DM_ROOMS_CHANGED_EVENT, onChanged);
      window.removeEventListener("focus", onChanged);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [accessToken, reload]);

  return { rooms, loading, error, reload };
}
