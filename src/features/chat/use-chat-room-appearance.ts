"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { createDefaultRoomAppearance } from "./chat-appearance-presets";
import { chatRoomAppearanceApi } from "./chat-appearance-service";
import type { ChatRoomAppearance } from "./types";

const appearanceCache = new Map<string, ChatRoomAppearance>();

function subscribeDarkTheme(onStoreChange: () => void): () => void {
  if (typeof document === "undefined") {
    return () => undefined;
  }
  const observer = new MutationObserver(onStoreChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class", "data-theme"],
  });
  return () => observer.disconnect();
}

function getDarkThemeSnapshot(): boolean {
  if (typeof document === "undefined") {
    return false;
  }
  const rootElement = document.documentElement;
  return (
    rootElement.classList.contains("dark") ||
    rootElement.getAttribute("data-theme") === "dark"
  );
}

function getDarkThemeServerSnapshot(): boolean {
  return false;
}

export function useChatRoomAppearance(roomId: string | null) {
  const [loadedAppearance, setLoadedAppearance] =
    useState<ChatRoomAppearance | null>(null);
  const isDarkTheme = useSyncExternalStore(
    subscribeDarkTheme,
    getDarkThemeSnapshot,
    getDarkThemeServerSnapshot,
  );

  useEffect(() => {
    if (!roomId) {
      return;
    }

    let cancelled = false;
    chatRoomAppearanceApi
      .getRoomAppearance(roomId)
      .then((fetchedAppearance) => {
        if (cancelled) return;
        appearanceCache.set(roomId, fetchedAppearance);
        setLoadedAppearance(fetchedAppearance);
      })
      .catch(() => {
        // Keep cached or default appearance if fetch fails temporarily.
      });

    return () => {
      cancelled = true;
    };
  }, [roomId]);

  const applyAppearance = useCallback((nextAppearance: ChatRoomAppearance) => {
    appearanceCache.set(nextAppearance.roomId, nextAppearance);
    setLoadedAppearance(nextAppearance);
  }, []);

  const appearance = !roomId
    ? null
    : loadedAppearance?.roomId === roomId
      ? loadedAppearance
      : (appearanceCache.get(roomId) ?? createDefaultRoomAppearance(roomId));

  return {
    appearance,
    isDarkTheme,
    applyAppearance,
  };
}
