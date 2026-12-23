"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { Avatar } from "@/src/components/ui/avatar";
import { useAuth } from "@/src/features/auth/auth-provider";
import { CHAT_TOAST_SPARKLE_LOTTIE } from "./chat-lottie-data";
import { ChatLottieIcon } from "./chat-lottie-icon";
import { CHAT_DM_ROOMS_CHANGED_EVENT, chatApi } from "./chat-service";
import { CHAT_GROUPS_CHANGED_EVENT, groupChatApi } from "./group-chat-service";
import type { ChatMessage, ChatWsEventPayload } from "./types";
import { useChatUserNotifications } from "./use-chat-websocket";

const TOAST_AUTO_DISMISS_MS = 5_000;
const MAX_VISIBLE_TOASTS = 3;

interface RoomNotificationMetadata {
  kind: "dm" | "group";
  projectId: string | null;
  muted: boolean;
  roomName: string | null;
}

interface ChatMessageToastItem {
  toastId: string;
  roomId: string;
  senderName: string;
  senderAvatarUrl: string | null;
  roomLabel: string | null;
  messagePreview: string;
  targetHref: string;
}

function normalizeRouteSegment(rawSegment: string): string {
  try {
    return decodeURIComponent(rawSegment);
  } catch {
    return rawSegment;
  }
}

function isViewingTargetRoom(
  pathname: string,
  roomId: string,
  projectId: string | null,
): boolean {
  const normalizedPath = pathname.replace(/\/+$/, "");
  const dmPrefix = "/chat/";
  if (normalizedPath.startsWith(dmPrefix) && !normalizedPath.startsWith("/chat/groups/")) {
    const activeRoomSegment = normalizeRouteSegment(normalizedPath.slice(dmPrefix.length).split("/")[0] ?? "");
    if (activeRoomSegment === roomId) {
      return true;
    }
  }
  const globalGroupPrefix = "/chat/groups/";
  if (normalizedPath.startsWith(globalGroupPrefix)) {
    const activeGroupSegment = normalizeRouteSegment(
      normalizedPath.slice(globalGroupPrefix.length).split("/")[0] ?? "",
    );
    if (activeGroupSegment === roomId) {
      return true;
    }
  }
  if (projectId) {
    const projectMatch = normalizedPath.match(/^\/projects\/([^/]+)\/chat-groups\/([^/]+)/);
    if (projectMatch) {
      const activeProjectSegment = normalizeRouteSegment(projectMatch[1] ?? "");
      const activeGroupSegment = normalizeRouteSegment(projectMatch[2] ?? "");
      if (activeProjectSegment === projectId && activeGroupSegment === roomId) {
        return true;
      }
    }
  }
  return false;
}

function resolveMessagePreview(
  incomingMessage: ChatMessage,
  fallbacks: {
    photo: string;
    file: string;
    gif: string;
    sharedPost: string;
    newMessage: string;
  },
): string {
  const trimmedContent = incomingMessage.content?.trim();
  if (trimmedContent) {
    return trimmedContent;
  }
  const attachments = incomingMessage.attachments ?? [];
  if (attachments.length > 0) {
    const hasOnlyImages = attachments.every((attachment) => attachment.mediaKind === "IMAGE");
    return hasOnlyImages ? fallbacks.photo : fallbacks.file;
  }
  if (incomingMessage.gif) {
    return fallbacks.gif;
  }
  if (incomingMessage.sharedPostId || incomingMessage.sharedPost) {
    return fallbacks.sharedPost;
  }
  return fallbacks.newMessage;
}

function buildTargetHref(roomId: string, metadata: RoomNotificationMetadata): string {
  if (metadata.kind === "dm") {
    return `/chat/${encodeURIComponent(roomId)}`;
  }
  if (metadata.projectId) {
    return `/projects/${encodeURIComponent(metadata.projectId)}/chat-groups/${encodeURIComponent(roomId)}`;
  }
  return `/chat/groups/${encodeURIComponent(roomId)}`;
}

function ChatMessageToastCard({
  toastItem,
  onDismiss,
  onOpenChat,
  closeLabel,
  openChatLabel,
}: {
  toastItem: ChatMessageToastItem;
  onDismiss: (toastId: string) => void;
  onOpenChat: (toastItem: ChatMessageToastItem) => void;
  closeLabel: string;
  openChatLabel: string;
}) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [isHovered, setIsHovered] = useState(false);
  const remainingMsRef = useRef<number>(TOAST_AUTO_DISMISS_MS);
  const timerStartedAtRef = useRef<number>(0);
  const dismissTimerRef = useRef<number | null>(null);

  const clearDismissTimer = useCallback(() => {
    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
  }, []);

  const scheduleDismissTimer = useCallback(
    (delayMs: number) => {
      clearDismissTimer();
      const safeDelayMs = Math.max(0, delayMs);
      timerStartedAtRef.current = Date.now();
      dismissTimerRef.current = window.setTimeout(() => {
        dismissTimerRef.current = null;
        onDismiss(toastItem.toastId);
      }, safeDelayMs);
    },
    [clearDismissTimer, onDismiss, toastItem.toastId],
  );

  useEffect(() => {
    scheduleDismissTimer(remainingMsRef.current);
    return () => {
      clearDismissTimer();
    };
  }, [clearDismissTimer, scheduleDismissTimer]);

  const handleMouseEnter = () => {
    if (dismissTimerRef.current !== null) {
      const elapsedMs = Date.now() - timerStartedAtRef.current;
      remainingMsRef.current = Math.max(0, remainingMsRef.current - elapsedMs);
      clearDismissTimer();
    }
    setIsHovered(true);
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    if (remainingMsRef.current <= 0) {
      onDismiss(toastItem.toastId);
      return;
    }
    scheduleDismissTimer(remainingMsRef.current);
  };

  const handleCloseClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    clearDismissTimer();
    onDismiss(toastItem.toastId);
  };

  const handleCardKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      clearDismissTimer();
      onOpenChat(toastItem);
    }
  };

  return (
    <motion.div
      layout
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 96, scale: 0.96 }}
      animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, x: 0, scale: 1 }}
      exit={
        prefersReducedMotion
          ? { opacity: 0, transition: { duration: 0.15 } }
          : { opacity: 0, x: 420, transition: { duration: 0.3, ease: [0.4, 0, 1, 1] } }
      }
      transition={{ type: "spring", stiffness: 380, damping: 30, mass: 0.9 }}
      className="pointer-events-auto relative overflow-hidden rounded-modal border border-default bg-surface shadow-elevated"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* Pronounced ripple wave sweeping across the card */}
      {!prefersReducedMotion ? (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 -left-1/2 w-2/3 skew-x-[-18deg] bg-gradient-to-r from-transparent via-brand/20 to-transparent"
          animate={{ x: ["-30%", "290%"] }}
          transition={{ duration: 2.1, repeat: Infinity, repeatDelay: 0.6, ease: "easeInOut" }}
        />
      ) : null}

      <div
        role="button"
        tabIndex={0}
        aria-label={`${openChatLabel}: ${toastItem.senderName}`}
        onClick={() => {
          clearDismissTimer();
          onOpenChat(toastItem);
        }}
        onKeyDown={handleCardKeyDown}
        className="focus-ring relative flex items-start gap-3 p-3.5 pr-10 text-left transition-colors hover:bg-subtle/60"
      >
        <div className="relative mt-0.5 shrink-0">
          {!prefersReducedMotion ? (
            <>
              <motion.span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full border-2 border-brand/75 bg-brand/15"
                animate={{ scale: [1, 1.9], opacity: [0.85, 0] }}
                transition={{ duration: 1.8, repeat: Infinity, ease: "easeOut" }}
              />
              <motion.span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full border-2 border-brand/55"
                animate={{ scale: [1, 1.9], opacity: [0.7, 0] }}
                transition={{ duration: 1.8, delay: 0.6, repeat: Infinity, ease: "easeOut" }}
              />
              <motion.span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full border border-brand/40"
                animate={{ scale: [1, 1.9], opacity: [0.55, 0] }}
                transition={{ duration: 1.8, delay: 1.2, repeat: Infinity, ease: "easeOut" }}
              />
            </>
          ) : null}
          <Avatar
            name={toastItem.senderName}
            avatarUrl={toastItem.senderAvatarUrl}
            className="relative z-10 size-10 ring-2 ring-brand-soft"
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-sm font-semibold text-primary">
              {toastItem.senderName}
            </p>
            {toastItem.roomLabel ? (
              <span className="max-w-[7.5rem] shrink-0 truncate rounded-control bg-brand-soft px-1.5 py-0.5 text-[10px] font-semibold text-brand-strong">
                {toastItem.roomLabel}
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 line-clamp-2 break-words text-xs leading-relaxed text-secondary">
            {toastItem.messagePreview}
          </p>
        </div>

        <ChatLottieIcon
          animationData={CHAT_TOAST_SPARKLE_LOTTIE}
          className="pointer-events-none absolute bottom-2 right-2 size-7 opacity-80"
        />
      </div>

      <button
        type="button"
        onClick={handleCloseClick}
        aria-label={closeLabel}
        className="focus-ring absolute right-2 top-2 z-20 grid size-7 place-items-center rounded-control text-secondary transition-colors hover:bg-subtle hover:text-primary"
      >
        <X className="size-4" aria-hidden="true" />
      </button>

      <div aria-hidden="true" className="h-0.5 w-full bg-subtle">
        <div
          className="chat-toast-countdown h-full w-full bg-brand"
          style={{ animationPlayState: isHovered ? "paused" : "running" }}
        />
      </div>
    </motion.div>
  );
}

export function ChatMessageToastHost() {
  const { accessToken, profile } = useAuth();
  const { t } = useI18n();
  const pathname = usePathname() ?? "";
  const router = useRouter();

  const [visibleToasts, setVisibleToasts] = useState<ChatMessageToastItem[]>([]);
  const currentAccountId = profile?.accountId ?? null;
  const pathnameRef = useRef(pathname);
  const roomMetadataCacheRef = useRef<Map<string, RoomNotificationMetadata>>(new Map());
  const seenMessageIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  const refreshGlobalRoomMetadata = useCallback(async () => {
    if (!accessToken) {
      return;
    }
    const [dmResult, globalGroupResult] = await Promise.allSettled([
      chatApi.listDirectMessages(0, 50),
      groupChatApi.listGroups(null, { archived: false, page: 0, size: 50 }),
    ]);

    const nextCache = new Map(roomMetadataCacheRef.current);
    if (dmResult.status === "fulfilled") {
      for (const directRoom of dmResult.value.items ?? []) {
        nextCache.set(directRoom.roomId, {
          kind: "dm",
          projectId: null,
          muted: Boolean(directRoom.muted),
          roomName: null,
        });
      }
    }
    if (globalGroupResult.status === "fulfilled") {
      for (const groupRoom of globalGroupResult.value.items ?? []) {
        nextCache.set(groupRoom.roomId, {
          kind: "group",
          projectId: groupRoom.projectId ?? null,
          muted: Boolean(groupRoom.muted),
          roomName: groupRoom.name ?? null,
        });
      }
    }
    roomMetadataCacheRef.current = nextCache;
  }, [accessToken]);

  useEffect(() => {
    if (!accessToken) {
      roomMetadataCacheRef.current.clear();
      seenMessageIdsRef.current.clear();
      return;
    }
    void refreshGlobalRoomMetadata();

    const handleRoomListsChanged = () => {
      void refreshGlobalRoomMetadata();
    };
    window.addEventListener(CHAT_DM_ROOMS_CHANGED_EVENT, handleRoomListsChanged);
    window.addEventListener(CHAT_GROUPS_CHANGED_EVENT, handleRoomListsChanged);
    return () => {
      window.removeEventListener(CHAT_DM_ROOMS_CHANGED_EVENT, handleRoomListsChanged);
      window.removeEventListener(CHAT_GROUPS_CHANGED_EVENT, handleRoomListsChanged);
    };
  }, [accessToken, refreshGlobalRoomMetadata]);

  const resolveRoomMetadata = useCallback(
    async (roomId: string, projectId: string | null): Promise<RoomNotificationMetadata | null> => {
      const cachedMetadata = roomMetadataCacheRef.current.get(roomId);
      if (cachedMetadata) {
        return cachedMetadata;
      }
      if (projectId) {
        try {
          const groupDetail = await groupChatApi.getGroupDetail(projectId, roomId);
          const resolvedMetadata: RoomNotificationMetadata = {
            kind: "group",
            projectId: groupDetail.projectId ?? projectId,
            muted: Boolean(groupDetail.muted),
            roomName: groupDetail.name ?? null,
          };
          roomMetadataCacheRef.current.set(roomId, resolvedMetadata);
          return resolvedMetadata;
        } catch {
          return {
            kind: "group",
            projectId,
            muted: false,
            roomName: null,
          };
        }
      }

      await refreshGlobalRoomMetadata();
      const refreshedMetadata = roomMetadataCacheRef.current.get(roomId);
      if (refreshedMetadata) {
        return refreshedMetadata;
      }

      try {
        const groupDetail = await groupChatApi.getGroupDetail(null, roomId);
        const resolvedMetadata: RoomNotificationMetadata = {
          kind: "group",
          projectId: null,
          muted: Boolean(groupDetail.muted),
          roomName: groupDetail.name ?? null,
        };
        roomMetadataCacheRef.current.set(roomId, resolvedMetadata);
        return resolvedMetadata;
      } catch {
        return {
          kind: "dm",
          projectId: null,
          muted: false,
          roomName: null,
        };
      }
    },
    [refreshGlobalRoomMetadata],
  );

  const dismissToast = useCallback((toastId: string) => {
    setVisibleToasts((currentToasts) =>
      currentToasts.filter((toastItem) => toastItem.toastId !== toastId),
    );
  }, []);

  const handleOpenChat = useCallback(
    (toastItem: ChatMessageToastItem) => {
      dismissToast(toastItem.toastId);
      router.push(toastItem.targetHref);
    },
    [dismissToast, router],
  );

  const handleUserNotification = useCallback(
    async (eventPayload: ChatWsEventPayload) => {
      if (!currentAccountId) {
        return;
      }
      if (eventPayload.eventType === "ROOM_MUTE_UPDATED") {
        const muteRoomId =
          eventPayload.roomId ??
          (typeof eventPayload.data?.roomId === "string" ? eventPayload.data.roomId : null);
        const mutedValue =
          typeof eventPayload.data?.muted === "boolean" ? eventPayload.data.muted : null;
        if (muteRoomId && mutedValue !== null) {
          const existing = roomMetadataCacheRef.current.get(muteRoomId);
          if (existing) {
            roomMetadataCacheRef.current.set(muteRoomId, {
              ...existing,
              muted: mutedValue,
            });
          } else {
            roomMetadataCacheRef.current.set(muteRoomId, {
              kind: eventPayload.projectId ? "group" : "dm",
              projectId: eventPayload.projectId ?? null,
              muted: mutedValue,
              roomName: null,
            });
          }
        }
        return;
      }

      if (eventPayload.eventType !== "MESSAGE_CREATED" || !eventPayload.data) {
        return;
      }

      const incomingMessage = eventPayload.data as unknown as ChatMessage;
      const roomId = incomingMessage.roomId ?? eventPayload.roomId;
      if (!roomId || !incomingMessage.messageId) {
        return;
      }
      if (
        incomingMessage.senderAccountId === currentAccountId ||
        incomingMessage.systemEventType != null ||
        incomingMessage.revoked
      ) {
        return;
      }
      if (seenMessageIdsRef.current.has(incomingMessage.messageId)) {
        return;
      }

      const projectId = incomingMessage.projectId ?? eventPayload.projectId ?? null;
      if (isViewingTargetRoom(pathnameRef.current, roomId, projectId)) {
        return;
      }

      const roomMetadata = await resolveRoomMetadata(roomId, projectId);
      if (!roomMetadata || roomMetadata.muted) {
        return;
      }
      if (isViewingTargetRoom(pathnameRef.current, roomId, roomMetadata.projectId)) {
        return;
      }

      seenMessageIdsRef.current.add(incomingMessage.messageId);
      if (seenMessageIdsRef.current.size > 200) {
        const oldestMessageId = seenMessageIdsRef.current.values().next().value;
        if (oldestMessageId) {
          seenMessageIdsRef.current.delete(oldestMessageId);
        }
      }

      const senderName =
        incomingMessage.senderDisplayName?.trim() || t("chat.toast.unknownSender");
      const nextToast: ChatMessageToastItem = {
        toastId: incomingMessage.messageId,
        roomId,
        senderName,
        senderAvatarUrl: incomingMessage.senderAvatarUrl ?? null,
        roomLabel: roomMetadata.kind === "group" ? roomMetadata.roomName : null,
        messagePreview: resolveMessagePreview(incomingMessage, {
          photo: t("chat.attachments.sentPhotoFallback"),
          file: t("chat.attachments.sentFileFallback"),
          gif: t("chat.gif.fallbackLabel"),
          sharedPost: t("chat.toast.sharedPostFallback"),
          newMessage: t("chat.toast.newMessageFallback"),
        }),
        targetHref: buildTargetHref(roomId, roomMetadata),
      };

      setVisibleToasts((currentToasts) => {
        const filtered = currentToasts.filter(
          (existingToast) => existingToast.toastId !== nextToast.toastId,
        );
        const appended = [...filtered, nextToast];
        return appended.slice(-MAX_VISIBLE_TOASTS);
      });
    },
    [currentAccountId, resolveRoomMetadata, t],
  );

  useChatUserNotifications({
    accessToken,
    enabled: Boolean(accessToken && currentAccountId),
    onNotification: (eventPayload) => {
      void handleUserNotification(eventPayload);
    },
  });

  if (!accessToken || !currentAccountId) {
    return null;
  }

  return (
    <aside
      aria-label={t("chat.toast.regionLabel")}
      aria-live="polite"
      className="pointer-events-none fixed bottom-5 right-5 z-50 flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-3"
    >
      <AnimatePresence initial={false}>
        {visibleToasts.map((toastItem) => (
          <ChatMessageToastCard
            key={toastItem.toastId}
            toastItem={toastItem}
            onDismiss={dismissToast}
            onOpenChat={handleOpenChat}
            closeLabel={t("chat.toast.close")}
            openChatLabel={t("chat.toast.openChat")}
          />
        ))}
      </AnimatePresence>
    </aside>
  );
}
