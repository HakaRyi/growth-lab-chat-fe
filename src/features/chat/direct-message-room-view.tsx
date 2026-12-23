"use client";

import Link from "next/link";
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  Bookmark,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Copy,
  EyeOff,
  FileText,
  Info,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Pin,
  PinOff,
  Reply,
  RotateCcw,
  Search,
  Palette,
  Send,
  Smile,
  SmilePlus,
  X,
} from "lucide-react";
import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { Avatar } from "@/src/components/ui/avatar";
import { Button } from "@/src/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/src/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/src/components/ui/dropdown-menu";
import { Skeleton } from "@/src/components/ui/skeleton";
import { Input, Textarea } from "@/src/components/ui/input";
import { useAuth } from "@/src/features/auth/auth-provider";
import { SharedPostCard } from "@/src/features/channels/shared-post-card";
import { cn } from "@/src/lib/utils";
import {
  CHAT_MAX_CONTENT_CODE_POINTS,
  ChatRequestError,
  chatApi,
  countCodePoints,
  generateClientMessageId,
  publishChatDmRoomsChanged,
  splitMessageContent,
} from "./chat-service";
import { ChatComposerActionMenu } from "./chat-composer-action-menu";
import { ChatEmojiPicker } from "./chat-emoji-picker";
import { isJumboEmojiMessage } from "./chat-emoji-utils";
import { ChatGifMessage } from "./chat-gif-message";
import { ChatGifPicker } from "./chat-gif-picker";
import {
  ChatImageAttachments,
  ChatImageLightbox,
  type LightboxImageItem,
} from "./chat-image-attachments";
import { CHAT_BUBBLES_LOTTIE, CHAT_SPARK_LOTTIE } from "./chat-lottie-data";
import { ChatLottieIcon } from "./chat-lottie-icon";
import {
  CHAT_ATTACHMENT_INPUT_ACCEPT,
  CHAT_MAX_ATTACHMENTS_PER_MESSAGE,
  createPendingAttachment,
  formatAttachmentFileSize,
  revokePendingImagePreview,
  validateChatAttachmentFile,
} from "./chat-media-upload";
import {
  SmoothCaretTextarea,
  type CaretViewportPoint,
  type SmoothCaretHandle,
} from "./smooth-caret-textarea";
import { ChatReactionBadges } from "./chat-reaction-badges";
import {
  ChatReactionPicker,
  findReactionAnimationTarget,
  launchReactionFlyAnimation,
} from "./chat-reaction-picker";
import { DirectMessageInfoDrawer } from "./direct-message-info-drawer";
import "./chat-appearance.css";
import { ChatAppearanceDialog } from "./chat-appearance-dialog";
import {
  getBubbleAppearanceClasses,
  resolveRoomAppearanceVars,
} from "./chat-appearance-presets";
import { ChatRoomWallpaperLayer } from "./chat-room-wallpaper-layer";
import type {
  ChatGifItem,
  ChatMessage,
  ChatMessageReactionChangedEvent,
  ChatMessageReactionType,
  ChatMessageReplyPreview,
  ChatRoomAppearance,
  ChatWsEventPayload,
  LocalChatMessage,
  LocalPendingImageAttachment,
} from "./types";
import { useChatRoomAppearance } from "./use-chat-room-appearance";
import { formatPresenceLastSeen, useChatPresence } from "./use-chat-presence";
import { truncateReplyPreview, useChatMessages } from "./use-chat-messages";
import { useChatTyping } from "./use-chat-typing";
import { ChatTypingIndicator } from "./chat-typing-indicator";
import { useChatWebSocket } from "./use-chat-websocket";
import { useDirectMessageRooms } from "./use-direct-message-rooms";

function dateBucketKey(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

const GROUP_WINDOW_MS = 5 * 60 * 1000;

function isSameMessageGroup(a: LocalChatMessage, b: LocalChatMessage): boolean {
  if (a.systemEventType || b.systemEventType) return false;
  if (a.senderAccountId !== b.senderAccountId) return false;
  if (dateBucketKey(a.createdAt) !== dateBucketKey(b.createdAt)) return false;
  const timeA = new Date(a.createdAt).getTime();
  const timeB = new Date(b.createdAt).getTime();
  if (Number.isNaN(timeA) || Number.isNaN(timeB)) return true;
  return Math.abs(timeB - timeA) <= GROUP_WINDOW_MS;
}

function formatDateDivider(
  iso: string,
  locale: "en" | "vi",
  t: ReturnType<typeof useI18n>["t"],
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";

  const now = new Date();
  const todayKey = dateBucketKey(now.toISOString());
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = dateBucketKey(yesterday.toISOString());
  const key = dateBucketKey(iso);

  if (key === todayKey) return t("chat.message.today");
  if (key === yesterdayKey) return t("chat.message.yesterday");

  return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function formatMessageTime(iso: string, locale: "en" | "vi"): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

const MESSAGE_URL_SPLIT_REGEX = /(https?:\/\/[^\s<>"']+)/gi;
const MESSAGE_URL_TRAILING_PUNCTUATION_REGEX = /[.,;:!?)]+$/;

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsedUrl = new URL(rawUrl);
    return parsedUrl.protocol === "http:" || parsedUrl.protocol === "https:";
  } catch {
    return false;
  }
}

function renderMessageContentWithLinks(
  content: string | null | undefined,
  isOwn: boolean,
): React.ReactNode {
  if (!content) return null;
  const parts = content.split(MESSAGE_URL_SPLIT_REGEX);
  const linkClass = isOwn
    ? "break-all underline decoration-on-brand/75 underline-offset-2 hover:decoration-on-brand"
    : "break-all font-medium text-brand-strong underline decoration-brand/55 underline-offset-2 hover:decoration-brand";

  return parts.map((part, partIndex) => {
    if (!part) return null;
    if (!/^https?:\/\//i.test(part)) {
      return <Fragment key={partIndex}>{part}</Fragment>;
    }
    const trailingMatch = part.match(MESSAGE_URL_TRAILING_PUNCTUATION_REGEX);
    const trailingText = trailingMatch ? trailingMatch[0] : "";
    const cleanUrl = trailingText ? part.slice(0, -trailingText.length) : part;
    if (!cleanUrl || !isSafeHttpUrl(cleanUrl)) {
      return <Fragment key={partIndex}>{part}</Fragment>;
    }

    return (
      <Fragment key={partIndex}>
        <a
          href={cleanUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={linkClass}
        >
          {cleanUrl}
        </a>
        {trailingText}
      </Fragment>
    );
  });
}

function renderHighlightedSnippet(
  text: string,
  query: string,
): React.ReactNode {
  const trimmed = query.trim();
  if (!trimmed) return text;
  const lowerText = text.toLowerCase();
  const lowerQuery = trimmed.toLowerCase();
  const matchIndex = lowerText.indexOf(lowerQuery);
  if (matchIndex < 0) return text;
  return (
    <>
      {text.slice(0, matchIndex)}
      <mark className="rounded bg-brand-soft px-0.5 font-semibold text-brand-strong">
        {text.slice(matchIndex, matchIndex + trimmed.length)}
      </mark>
      {text.slice(matchIndex + trimmed.length)}
    </>
  );
}

export function DirectMessageRoomView({ roomId }: { roomId: string }) {
  const { locale, t } = useI18n();
  const { accessToken, profile } = useAuth();
  const { rooms, reload: reloadRooms } = useDirectMessageRooms();
  const room = useMemo(
    () => rooms.find((item) => item.roomId === roomId) ?? null,
    [rooms, roomId],
  );

  const [livePeerLastReadSeq, setLivePeerLastReadSeq] = useState(0);
  const effectivePeerLastReadSeq = Math.max(
    room?.peerLastReadSeq ?? 0,
    livePeerLastReadSeq,
  );

  const applyRealtimeMessageRef = useRef<
    ((incoming: ChatMessage, markReadIfVisible?: boolean) => void) | null
  >(null);
  const applyRealtimeReactionRef = useRef<
    ((event: ChatMessageReactionChangedEvent) => void) | null
  >(null);
  const applyHiddenMessageForMeRef = useRef<
    ((messageId: string) => void) | null
  >(null);
  const reloadMessagesRef = useRef<(() => Promise<void>) | null>(null);
  const refreshMessagesRef = useRef<(() => Promise<void>) | null>(null);
  const refreshPinnedMessagesRef = useRef<(() => void) | null>(null);
  const handleTypingEventRef = useRef<
    ((payload: ChatWsEventPayload) => void) | null
  >(null);
  const clearTypingUserRef = useRef<((accountId: string) => void) | null>(null);
  const [appearanceDialogOpen, setAppearanceDialogOpen] = useState(false);
  const {
    appearance: roomAppearance,
    isDarkTheme,
    applyAppearance: applyRoomAppearance,
  } = useChatRoomAppearance(roomId);
  const roomAppearanceVars = useMemo(
    () => resolveRoomAppearanceVars(roomAppearance, isDarkTheme),
    [roomAppearance, isDarkTheme],
  );
  const applyRoomAppearanceRef = useRef(applyRoomAppearance);
  useEffect(() => {
    applyRoomAppearanceRef.current = applyRoomAppearance;
  }, [applyRoomAppearance]);

  const applyPresenceEventRef = useRef<
    ((payload: ChatWsEventPayload) => void) | null
  >(null);

  const { connected: realtimeConnected, sendTyping } = useChatWebSocket({
    accessToken,
    projectId: null,
    roomId,
    enabled: Boolean(accessToken && roomId),
    onRoomEvent: (payload) => {
      if (
        payload.eventType === "TYPING_STARTED" ||
        payload.eventType === "TYPING_STOPPED"
      ) {
        handleTypingEventRef.current?.(payload);
        return;
      }
      if (
        payload.eventType === "MESSAGE_CREATED" ||
        payload.eventType === "MESSAGE_UPDATED" ||
        payload.eventType === "MESSAGE_REVOKED" ||
        payload.eventType === "MESSAGE_PINNED" ||
        payload.eventType === "MESSAGE_UNPINNED"
      ) {
        const incoming = payload.data as ChatMessage | null;
        if (incoming?.messageId && typeof incoming.seq === "number") {
          if (
            payload.eventType === "MESSAGE_CREATED" &&
            incoming.senderAccountId
          ) {
            clearTypingUserRef.current?.(incoming.senderAccountId);
          }
          applyRealtimeMessageRef.current?.(
            incoming,
            payload.eventType === "MESSAGE_CREATED",
          );
          if (
            incoming.sharedPostId &&
            !incoming.sharedPost &&
            !incoming.revoked
          ) {
            void refreshMessagesRef.current?.();
          }
        }
        if (
          payload.eventType === "MESSAGE_PINNED" ||
          payload.eventType === "MESSAGE_UNPINNED" ||
          payload.eventType === "MESSAGE_REVOKED"
        ) {
          refreshPinnedMessagesRef.current?.();
        }
        publishChatDmRoomsChanged();
        return;
      }
      if (payload.eventType === "ROOM_APPEARANCE_UPDATED") {
        const nextAppearance = payload.data as ChatRoomAppearance | null;
        if (nextAppearance?.roomId === roomId) {
          applyRoomAppearanceRef.current(nextAppearance);
        }
        return;
      }
      if (payload.eventType === "MESSAGE_REACTION_CHANGED") {
        const eventData =
          payload.data as ChatMessageReactionChangedEvent | null;
        if (eventData?.messageId) {
          applyRealtimeReactionRef.current?.(eventData);
        }
        return;
      }
      if (payload.eventType === "READ_STATE_UPDATED") {
        const data = payload.data as {
          accountId?: unknown;
          lastReadSeq?: unknown;
        } | null;
        const readerId =
          typeof data?.accountId === "string" ? data.accountId : null;
        const readSeq =
          typeof data?.lastReadSeq === "number" ? data.lastReadSeq : null;
        if (readerId && readerId === profile?.accountId) {
          publishChatDmRoomsChanged();
        } else if (readSeq !== null) {
          setLivePeerLastReadSeq((prev) => Math.max(prev, readSeq));
        }
      }
    },
    onUserNotification: (payload) => {
      if (payload.eventType === "PRESENCE_UPDATED") {
        applyPresenceEventRef.current?.(payload);
        return;
      }
      publishChatDmRoomsChanged();
      if (
        payload.eventType === "MESSAGE_HIDDEN_FOR_ME" &&
        payload.roomId === roomId
      ) {
        const hiddenMessageId =
          typeof payload.data?.messageId === "string"
            ? payload.data.messageId
            : null;
        if (hiddenMessageId) {
          applyHiddenMessageForMeRef.current?.(hiddenMessageId);
          refreshPinnedMessagesRef.current?.();
        }
        return;
      }
      if (
        payload.eventType === "ACCESS_REVOKED" &&
        (!payload.roomId || payload.roomId === roomId)
      ) {
        void reloadMessagesRef.current?.();
      }
    },
  });

  const {
    messages,
    hasMore,
    loading,
    loadingOlder,
    loadOlderError,
    error,
    reload,
    refresh,
    applyRealtimeMessage,
    applyRealtimeReaction,
    applyHiddenMessageForMe,
    loadOlder,
    sendMessage,
    sendGifMessage,
    retrySend,
    editMessage,
    revokeMessage,
    hideMessageForMe,
    pinMessage,
    unpinMessage,
    toggleReaction,
    markAllRead,
  } = useChatMessages(roomId, room?.lastReadSeq, { realtimeConnected });

  useEffect(() => {
    applyRealtimeMessageRef.current = applyRealtimeMessage;
  }, [applyRealtimeMessage]);

  useEffect(() => {
    applyRealtimeReactionRef.current = applyRealtimeReaction;
  }, [applyRealtimeReaction]);

  useEffect(() => {
    applyHiddenMessageForMeRef.current = applyHiddenMessageForMe;
  }, [applyHiddenMessageForMe]);

  useEffect(() => {
    reloadMessagesRef.current = reload;
  }, [reload]);

  useEffect(() => {
    refreshMessagesRef.current = refresh;
  }, [refresh]);

  const {
    typingUsers,
    handleTypingEvent,
    clearTypingUser,
    notifyTyping,
    stopTyping,
  } = useChatTyping({
    roomId,
    currentAccountId: profile?.accountId ?? null,
    enabled: Boolean(accessToken && roomId && !room?.isSelfChat),
    sendTyping,
  });

  useEffect(() => {
    handleTypingEventRef.current = handleTypingEvent;
  }, [handleTypingEvent]);

  useEffect(() => {
    clearTypingUserRef.current = clearTypingUser;
  }, [clearTypingUser]);

  const [drawerOpen, setDrawerOpen] = useState(true);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [gifPickerOpen, setGifPickerOpen] = useState(false);
  const [composerText, setComposerText] = useState("");
  const [composerError, setComposerError] = useState<string | null>(null);
  const [pendingImagesState, setPendingImagesState] = useState<{
    roomId: string;
    items: LocalPendingImageAttachment[];
  }>({ roomId, items: [] });
  const pendingImages = useMemo(
    () =>
      pendingImagesState.roomId === roomId ? pendingImagesState.items : [],
    [pendingImagesState, roomId],
  );
  const [isDraggingImages, setIsDraggingImages] = useState(false);
  const [lightboxState, setLightboxState] = useState<{
    items: LightboxImageItem[];
    activeIndex: number;
  } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [editingBusy, setEditingBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<LocalChatMessage | null>(
    null,
  );
  const [revoking, setRevoking] = useState(false);
  const [hideTarget, setHideTarget] = useState<LocalChatMessage | null>(null);
  const [hiding, setHiding] = useState(false);
  const [pinnedMessagesState, setPinnedMessagesState] = useState<{
    roomId: string;
    items: ChatMessage[];
  }>({ roomId, items: [] });
  const pinnedMessages = useMemo(
    () =>
      pinnedMessagesState.roomId === roomId ? pinnedMessagesState.items : [],
    [pinnedMessagesState, roomId],
  );
  const [pinnedListExpanded, setPinnedListExpanded] = useState(false);
  const [pinBusyMessageId, setPinBusyMessageId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<ChatMessage[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [openMenuMessageId, setOpenMenuMessageId] = useState<string | null>(
    null,
  );
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const [replyState, setReplyState] = useState<{
    roomId: string;
    target: ChatMessageReplyPreview;
  } | null>(null);
  const replyTarget =
    replyState && replyState.roomId === roomId ? replyState.target : null;
  const [reactionPickerState, setReactionPickerState] = useState<{
    roomId: string;
    messageId: string;
  } | null>(null);
  const reactionPickerMessageId =
    reactionPickerState && reactionPickerState.roomId === roomId
      ? reactionPickerState.messageId
      : null;
  const [highlightedMessageId, setHighlightedMessageId] = useState<
    string | null
  >(null);
  const [jumpNoticeState, setJumpNoticeState] = useState<{
    roomId: string;
    message: string;
  } | null>(null);
  const jumpNotice =
    jumpNoticeState && jumpNoticeState.roomId === roomId
      ? jumpNoticeState.message
      : null;

  const streamRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);
  const pendingImagesRef = useRef<LocalPendingImageAttachment[]>([]);
  const caretHandleRef = useRef<SmoothCaretHandle | null>(null);
  const quickLikeRef = useRef<HTMLSpanElement | null>(null);
  const emojiTriggerRef = useRef<HTMLButtonElement | null>(null);
  const gifTriggerRef = useRef<HTMLButtonElement | null>(null);
  const shouldAutoScrollRef = useRef(true);
  const prevLastKeyRef = useRef<string | null>(null);
  const flightOriginsRef = useRef<Map<string, CaretViewportPoint>>(new Map());

  const isSelfChat = Boolean(room?.isSelfChat);
  const peerAccountId = !isSelfChat
    ? (room?.peerAccount?.accountId ?? null)
    : null;
  const peerAccountIds = useMemo(
    () => (peerAccountId ? [peerAccountId] : []),
    [peerAccountId],
  );
  const { presenceByAccountId, applyPresenceEvent } = useChatPresence(
    peerAccountIds,
    Boolean(peerAccountId),
  );
  useEffect(() => {
    applyPresenceEventRef.current = applyPresenceEvent;
  }, [applyPresenceEvent]);
  const peerPresence = peerAccountId
    ? presenceByAccountId[peerAccountId]
    : undefined;
  const peerPresenceText = !realtimeConnected
    ? t("chat.room.syncingStatus")
    : peerPresence?.status === "ONLINE"
      ? t("chat.presence.online")
      : peerPresence?.status === "UNAVAILABLE"
        ? t("chat.presence.unavailable")
        : (formatPresenceLastSeen(
            peerPresence?.lastSeenAt,
            locale,
            t("chat.presence.lastSeen"),
          ) ?? t("chat.presence.offline"));
  const peerMessage = useMemo(
    () =>
      messages.find(
        (item) =>
          item.senderAccountId !== profile?.accountId && item.senderDisplayName,
      ) ?? null,
    [messages, profile?.accountId],
  );

  const displayName = isSelfChat
    ? t("chat.dm.selfChatTitle")
    : room?.peerAccount?.displayName ||
      room?.peerAccount?.email ||
      peerMessage?.senderDisplayName ||
      t("chat.dm.unknownUser");

  const peerEmail = isSelfChat
    ? (profile?.email ?? null)
    : (room?.peerAccount?.email ?? null);

  const peerAvatarUrl = isSelfChat
    ? (profile?.avatarUrl ?? null)
    : (room?.peerAccount?.avatarUrl ?? peerMessage?.senderAvatarUrl ?? null);

  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const prevScrollTop = textarea.scrollTop;
    const isCaretAtEnd =
      textarea.selectionStart === textarea.value.length &&
      textarea.selectionEnd === textarea.value.length;
    textarea.style.height = "auto";
    const nextHeight = Math.min(textarea.scrollHeight, 144);
    textarea.style.height = `${nextHeight}px`;
    if (textarea.scrollHeight > 144) {
      textarea.scrollTop = isCaretAtEnd ? textarea.scrollHeight : prevScrollTop;
    }
  }, [composerText]);

  useEffect(() => {
    shouldAutoScrollRef.current = true;
    prevLastKeyRef.current = null;
  }, [roomId]);

  useEffect(() => {
    const stream = streamRef.current;
    if (!stream || messages.length === 0) return;

    const lastMsg = messages[messages.length - 1];
    const lastKey = `${lastMsg.clientMessageId}:${lastMsg.seq}`;
    const isInitialLoad = prevLastKeyRef.current === null;
    const isNewTail = prevLastKeyRef.current !== lastKey;
    prevLastKeyRef.current = lastKey;

    if (isInitialLoad || (isNewTail && shouldAutoScrollRef.current)) {
      requestAnimationFrame(() => {
        if (streamRef.current) {
          streamRef.current.scrollTop = streamRef.current.scrollHeight;
        }
      });
    }
  }, [messages]);

  useLayoutEffect(() => {
    const stream = streamRef.current;
    if (!stream || flightOriginsRef.current.size === 0) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    for (const [clientId, origin] of Array.from(
      flightOriginsRef.current.entries(),
    )) {
      const target = stream.querySelector<HTMLElement>(
        `[data-flight-id="${clientId}"]`,
      );
      if (!target) continue;
      flightOriginsRef.current.delete(clientId);

      if (prefersReducedMotion || typeof target.animate !== "function") {
        continue;
      }

      for (const anim of target.getAnimations()) {
        anim.cancel();
      }

      const destRect = target.getBoundingClientRect();
      const dx = origin.x - (destRect.left + destRect.width / 2);
      const dy = origin.y - (destRect.top + destRect.height / 2);

      target.animate(
        [
          {
            transform: `translate3d(${dx}px, ${dy}px, 0) scale(0.72)`,
            opacity: 0.45,
          },
          {
            transform: "translate3d(0, -2px, 0) scale(1.02)",
            opacity: 1,
            offset: 0.82,
          },
          {
            transform: "translate3d(0, 0, 0) scale(1)",
            opacity: 1,
          },
        ],
        {
          duration: 560,
          easing: "cubic-bezier(0.16, 1, 0.3, 1)",
          fill: "both",
        },
      );
    }
  }, [messages]);

  function handleStreamScroll() {
    const stream = streamRef.current;
    if (!stream) return;
    const distanceFromBottom =
      stream.scrollHeight - stream.scrollTop - stream.clientHeight;
    shouldAutoScrollRef.current = distanceFromBottom < 80;
    if (distanceFromBottom > 240) {
      setShowScrollToBottom(true);
    } else if (distanceFromBottom <= 120) {
      setShowScrollToBottom(false);
    }
  }

  function scrollToBottom() {
    const stream = streamRef.current;
    if (!stream) return;
    shouldAutoScrollRef.current = true;
    setShowScrollToBottom(false);
    stream.scrollTo({ top: stream.scrollHeight, behavior: "smooth" });
  }

  async function handleLoadOlder() {
    const stream = streamRef.current;
    const previousHeight = stream?.scrollHeight ?? 0;
    const previousTop = stream?.scrollTop ?? 0;
    await loadOlder();
    if (stream) {
      requestAnimationFrame(() => {
        const delta = stream.scrollHeight - previousHeight;
        stream.scrollTop = previousTop + delta;
      });
    }
  }

  function captureTextareaFallbackOrigin(): CaretViewportPoint | null {
    const caretPoint = caretHandleRef.current?.getCaretViewportPoint();
    if (caretPoint) return caretPoint;
    const rect = textareaRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return { x: rect.left + 24, y: rect.top + rect.height / 2 };
  }

  function startReply(message: LocalChatMessage) {
    if (message.revoked || message.seq <= 0) return;
    setActionError(null);
    setReplyState({
      roomId,
      target: {
        messageId: message.messageId,
        seq: message.seq,
        senderAccountId: message.senderAccountId,
        senderDisplayName:
          message.senderAccountId === profile?.accountId
            ? t("chat.message.you")
            : message.senderDisplayName || displayName,
        contentPreview:
          truncateReplyPreview(message.content) ??
          (message.attachments?.length
            ? message.attachments.some((item) => item.mediaKind === "IMAGE")
              ? t("chat.attachments.sentPhotoFallback")
              : t("chat.attachments.sentFileFallback")
            : message.gif
              ? t("chat.gif.fallbackLabel")
              : null),
        revoked: false,
      },
    });
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  }

  useEffect(() => {
    if (!accessToken || !roomId) return;
    let cancelled = false;
    const loadPinned = () => {
      void chatApi
        .listPinnedMessages(roomId)
        .then((items) => {
          if (!cancelled) {
            setPinnedMessagesState({
              roomId,
              items: Array.isArray(items) ? items : [],
            });
          }
        })
        .catch(() => undefined);
    };
    refreshPinnedMessagesRef.current = loadPinned;
    loadPinned();
    return () => {
      cancelled = true;
      if (refreshPinnedMessagesRef.current === loadPinned) {
        refreshPinnedMessagesRef.current = null;
      }
    };
  }, [accessToken, roomId]);

  useEffect(() => {
    if (!searchOpen || !accessToken || !roomId) return;
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      return;
    }

    let cancelled = false;
    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      setSearchLoading(true);
      setSearchError(null);
      void chatApi
        .searchMessages(roomId, trimmed, 20)
        .then((items) => {
          if (!cancelled) {
            setSearchResults(Array.isArray(items) ? items : []);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setSearchResults([]);
            setSearchError(
              err instanceof Error ? err.message : t("chat.search.error"),
            );
          }
        })
        .finally(() => {
          if (!cancelled) {
            setSearchLoading(false);
          }
        });
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [searchOpen, searchQuery, accessToken, roomId, t]);

  async function jumpToMessage(targetMessageId: string) {
    setJumpNoticeState(null);
    const findElement = () =>
      streamRef.current?.querySelector<HTMLElement>(
        `[data-message-id="${CSS.escape(targetMessageId)}"]`,
      ) ?? null;

    let targetEl = findElement();
    if (!targetEl) {
      for (let attempt = 0; attempt < 3 && !targetEl; attempt += 1) {
        const loaded = await loadOlder();
        if (loaded.length === 0) break;
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => {
            window.setTimeout(resolve, 20);
          });
        });
        targetEl = findElement();
      }
    }

    if (!targetEl) {
      const notLoadedMsg = t("chat.message.replyTargetNotLoaded");
      setJumpNoticeState({ roomId, message: notLoadedMsg });
      window.setTimeout(() => {
        setJumpNoticeState((prev) =>
          prev?.roomId === roomId && prev.message === notLoadedMsg
            ? null
            : prev,
        );
      }, 3500);
      return;
    }

    shouldAutoScrollRef.current = false;
    targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedMessageId(targetMessageId);
    window.setTimeout(() => {
      setHighlightedMessageId((prev) =>
        prev === targetMessageId ? null : prev,
      );
    }, 1500);
  }

  useEffect(() => {
    const previousItems = pendingImagesRef.current;
    pendingImagesRef.current = pendingImages;
    for (const previousItem of previousItems) {
      if (
        !pendingImages.some((item) => item.localId === previousItem.localId)
      ) {
        // Keep previewUrl alive if it was handed over to optimistic messages;
        // explicit removal revokes directly in removePendingImage.
      }
    }
  }, [pendingImages]);

  useEffect(() => {
    return () => {
      for (const pendingImage of pendingImagesRef.current) {
        revokePendingImagePreview(pendingImage);
      }
    };
  }, []);

  async function addCandidateImageFiles(rawFiles: File[]) {
    if (rawFiles.length === 0 || error) return;

    const remainingSlots =
      CHAT_MAX_ATTACHMENTS_PER_MESSAGE - pendingImages.length;
    if (remainingSlots <= 0) {
      setComposerError(t("chat.attachments.tooManyFiles"));
      return;
    }

    const acceptedFiles: File[] = [];
    let firstError: string | null = null;

    for (const candidateFile of rawFiles) {
      const validationError = validateChatAttachmentFile(candidateFile);
      if (validationError === "type") {
        firstError ??= t("chat.attachments.invalidFileType");
        continue;
      }
      if (validationError === "image-size") {
        firstError ??= t("chat.attachments.imageTooLarge");
        continue;
      }
      if (validationError === "document-size") {
        firstError ??= t("chat.attachments.documentTooLarge");
        continue;
      }
      if (acceptedFiles.length >= remainingSlots) {
        firstError ??= t("chat.attachments.tooManyFiles");
        continue;
      }
      acceptedFiles.push(candidateFile);
    }

    if (acceptedFiles.length > 0) {
      const preparedItems = await Promise.all(
        acceptedFiles.map((file) => createPendingAttachment(file)),
      );
      setPendingImagesState((prev) => {
        const currentItems = prev.roomId === roomId ? prev.items : [];
        const availableSlots = Math.max(
          0,
          CHAT_MAX_ATTACHMENTS_PER_MESSAGE - currentItems.length,
        );
        const itemsToAdd = preparedItems.slice(0, availableSlots);
        for (const extraItem of preparedItems.slice(availableSlots)) {
          revokePendingImagePreview(extraItem);
          firstError ??= t("chat.attachments.tooManyFiles");
        }
        return {
          roomId,
          items: [...currentItems, ...itemsToAdd],
        };
      });
    }

    setComposerError(firstError);
  }

  function removePendingImage(localId: string) {
    setPendingImagesState((prev) => {
      if (prev.roomId !== roomId) return prev;
      const target = prev.items.find((item) => item.localId === localId);
      if (target) {
        revokePendingImagePreview(target);
      }
      return {
        roomId,
        items: prev.items.filter((item) => item.localId !== localId),
      };
    });
    if (composerError) {
      setComposerError(null);
    }
  }

  function handleComposerPaste(
    event: React.ClipboardEvent<HTMLTextAreaElement>,
  ) {
    const clipboardItems = event.clipboardData?.items;
    if (!clipboardItems) return;

    const pastedFiles: File[] = [];
    for (const clipboardItem of Array.from(clipboardItems)) {
      if (clipboardItem.kind === "file") {
        const pastedFile = clipboardItem.getAsFile();
        if (pastedFile) {
          pastedFiles.push(pastedFile);
        }
      }
    }

    if (pastedFiles.length > 0) {
      const plainText = event.clipboardData?.getData("text/plain") ?? "";
      if (!plainText) {
        event.preventDefault();
      }
      void addCandidateImageFiles(pastedFiles);
    }
  }

  function handleRoomDragEnter(event: React.DragEvent<HTMLElement>) {
    if (!event.dataTransfer?.types.includes("Files")) return;
    event.preventDefault();
    dragDepthRef.current += 1;
    setIsDraggingImages(true);
  }

  function handleRoomDragOver(event: React.DragEvent<HTMLElement>) {
    if (!event.dataTransfer?.types.includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  }

  function handleRoomDragLeave(event: React.DragEvent<HTMLElement>) {
    if (!event.dataTransfer?.types.includes("Files")) return;
    event.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDraggingImages(false);
    }
  }

  function handleRoomDrop(event: React.DragEvent<HTMLElement>) {
    if (!event.dataTransfer?.files?.length) return;
    event.preventDefault();
    dragDepthRef.current = 0;
    setIsDraggingImages(false);
    void addCandidateImageFiles(Array.from(event.dataTransfer.files));
  }

  async function handleSend() {
    const messageChunks = splitMessageContent(composerText);
    const imagesToSend = pendingImages;
    if (messageChunks.length === 0 && imagesToSend.length === 0) {
      setComposerError(t("chat.composer.emptyError"));
      return;
    }
    const origin = captureTextareaFallbackOrigin();
    const currentReply = replyTarget;
    stopTyping();
    setComposerError(null);
    setEmojiPickerOpen(false);
    setGifPickerOpen(false);
    setReplyState(null);
    shouldAutoScrollRef.current = true;
    setComposerText("");
    if (imagesToSend.length > 0) {
      setPendingImagesState({ roomId, items: [] });
    }

    if (messageChunks.length === 0) {
      const clientMessageId = generateClientMessageId();
      if (origin) {
        flightOriginsRef.current.set(clientMessageId, origin);
      }
      await sendMessage("", clientMessageId, currentReply, imagesToSend);
      return;
    }

    for (let index = 0; index < messageChunks.length; index++) {
      const clientMessageId = generateClientMessageId();
      if (index === 0 && origin) {
        flightOriginsRef.current.set(clientMessageId, origin);
      }
      await sendMessage(
        messageChunks[index],
        clientMessageId,
        index === 0 ? currentReply : null,
        index === 0 ? imagesToSend : undefined,
      );
    }
  }

  function handleQuickLike() {
    if (error) return;
    const clientMessageId = generateClientMessageId();
    const rect = quickLikeRef.current?.getBoundingClientRect();
    if (rect) {
      flightOriginsRef.current.set(clientMessageId, {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      });
    }
    setComposerError(null);
    setEmojiPickerOpen(false);
    setGifPickerOpen(false);
    shouldAutoScrollRef.current = true;
    void sendMessage("👍", clientMessageId);
  }

  async function handleSelectGif(gifItem: ChatGifItem) {
    if (error) return;
    const currentReply = replyTarget;
    stopTyping();
    setComposerError(null);
    setEmojiPickerOpen(false);
    setGifPickerOpen(false);
    setReplyState(null);
    shouldAutoScrollRef.current = true;
    await sendGifMessage(
      {
        gifId: gifItem.gifId,
        title: gifItem.title,
        url: gifItem.url,
        previewUrl: gifItem.previewUrl,
        width: gifItem.width,
        height: gifItem.height,
      },
      currentReply,
    );
  }

  function handleInsertEmoji(emoji: string) {
    const textarea = textareaRef.current;
    const start = textarea?.selectionStart ?? composerText.length;
    const end = textarea?.selectionEnd ?? composerText.length;
    const nextText =
      composerText.slice(0, start) + emoji + composerText.slice(end);
    setComposerText(nextText);
    if (composerError) setComposerError(null);

    const nextCaret = start + emoji.length;
    requestAnimationFrame(() => {
      const target = textareaRef.current;
      if (!target) return;
      target.focus();
      target.setSelectionRange(nextCaret, nextCaret);
    });
  }

  useEffect(() => {
    if (!reactionPickerMessageId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setReactionPickerState(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [reactionPickerMessageId]);

  async function handleToggleReaction(
    messageId: string,
    reactionType: ChatMessageReactionType,
  ) {
    setReactionPickerState(null);
    setActionError(null);
    try {
      await toggleReaction(messageId, reactionType);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : t("chat.reaction.error"),
      );
    }
  }

  function renderReactionPicker(
    message: LocalChatMessage,
    align: "left" | "right",
  ) {
    if (reactionPickerMessageId !== message.messageId) return null;
    return (
      <ChatReactionPicker
        messageId={message.messageId}
        align={align}
        selectedReaction={message.myReaction}
        onSelect={(emoji, sourceElement) => {
          const targetElement = findReactionAnimationTarget(message.messageId);
          launchReactionFlyAnimation(emoji, sourceElement, targetElement, align);
          void handleToggleReaction(message.messageId, emoji);
        }}
        onClose={() => setReactionPickerState(null)}
      />
    );
  }

  function renderReactionBadges(
    message: LocalChatMessage,
    align: "left" | "right",
  ) {
    if (message.revoked || message.seq <= 0) return null;
    return (
      <div
        data-message-reaction-anchor={message.messageId}
        className={cn(
          "flex w-full",
          align === "right" ? "justify-end" : "justify-start",
        )}
      >
        <ChatReactionBadges
          messageId={message.messageId}
          reactionCounts={message.reactionCounts}
          myReaction={message.myReaction}
          align={align}
          onToggleReaction={(emoji) =>
            void handleToggleReaction(message.messageId, emoji)
          }
        />
      </div>
    );
  }

  function startEdit(message: LocalChatMessage) {
    setActionError(null);
    setEditingId(message.messageId);
    setEditingText(message.content ?? "");
  }

  async function saveEdit(messageId: string) {
    const trimmed = editingText.trim();
    if (!trimmed || countCodePoints(trimmed) > CHAT_MAX_CONTENT_CODE_POINTS) {
      setActionError(t("chat.composer.tooLong"));
      return;
    }
    setEditingBusy(true);
    setActionError(null);
    try {
      await editMessage(messageId, trimmed);
      setEditingId(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : t("chat.message.actionFailed"),
      );
    } finally {
      setEditingBusy(false);
    }
  }

  async function confirmRevoke() {
    if (!revokeTarget) return;
    setRevoking(true);
    setActionError(null);
    try {
      await revokeMessage(revokeTarget.messageId);
      setRevokeTarget(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : t("chat.message.actionFailed"),
      );
    } finally {
      setRevoking(false);
    }
  }

  async function confirmHideForMe() {
    if (!hideTarget) return;
    const targetId = hideTarget.messageId;
    setHiding(true);
    setActionError(null);
    try {
      await hideMessageForMe(targetId);
      if (replyTarget?.messageId === targetId) {
        setReplyState(null);
      }
      if (editingId === targetId) {
        setEditingId(null);
      }
      setHideTarget(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : t("chat.message.hideForMeFailed"),
      );
    } finally {
      setHiding(false);
    }
  }

  async function handleTogglePin(chatMessage: ChatMessage) {
    if (chatMessage.revoked || chatMessage.seq <= 0 || pinBusyMessageId) {
      return;
    }
    const isCurrentlyPinned = Boolean(chatMessage.pinnedAt);
    setPinBusyMessageId(chatMessage.messageId);
    setActionError(null);
    try {
      if (isCurrentlyPinned) {
        await unpinMessage(chatMessage.messageId);
      } else {
        await pinMessage(chatMessage.messageId);
      }
      refreshPinnedMessagesRef.current?.();
    } catch (err) {
      if (
        err instanceof ChatRequestError &&
        (err.errorCode === "PIN_LIMIT_REACHED" || err.status === 409)
      ) {
        setActionError(t("chat.pin.limitReached"));
      } else {
        setActionError(
          err instanceof Error ? err.message : t("chat.pin.actionFailed"),
        );
      }
    } finally {
      setPinBusyMessageId(null);
    }
  }

  function handleCopyMessage(content: string | null | undefined) {
    if (!content?.trim()) return;
    void navigator.clipboard?.writeText(content);
  }

  function renderMessageActionBar(
    message: LocalChatMessage,
    isOwn: boolean,
    isConfirmed: boolean,
  ) {
    if (!isConfirmed) {
      return null;
    }

    const hasCopyableContent = Boolean(
      !message.revoked && message.content?.trim(),
    );
    const hasTopItems =
      !message.revoked && (isOwn || hasCopyableContent || message.seq > 0);
    const isToolbarPinned =
      openMenuMessageId === message.messageId ||
      reactionPickerMessageId === message.messageId;

    return (
      <div
        className={cn(
          "relative flex shrink-0 items-center gap-0.5 rounded-full border border-default bg-surface p-1 shadow-card transition-opacity focus-within:opacity-100 group-hover:opacity-100",
          isToolbarPinned ? "opacity-100" : "opacity-0",
        )}
      >
        {!message.revoked ? (
          <>
            <button
              type="button"
              data-reaction-trigger-for={message.messageId}
              aria-label={t("chat.reaction.add")}
              title={t("chat.reaction.add")}
              aria-expanded={reactionPickerMessageId === message.messageId}
              onClick={() =>
                setReactionPickerState((prev) =>
                  prev?.roomId === roomId &&
                  prev.messageId === message.messageId
                    ? null
                    : {
                        roomId,
                        messageId: message.messageId,
                      },
                )
              }
              className="focus-ring grid size-7 place-items-center rounded-full text-secondary transition-colors hover:bg-subtle hover:text-brand"
            >
              <SmilePlus className="size-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={t("chat.message.reply")}
              title={t("chat.message.reply")}
              onClick={() => startReply(message)}
              className="focus-ring grid size-7 place-items-center rounded-full text-secondary transition-colors hover:bg-subtle hover:text-brand"
            >
              <Reply className="size-3.5" aria-hidden="true" />
            </button>
          </>
        ) : null}

        <DropdownMenu
          open={openMenuMessageId === message.messageId}
          onOpenChange={(open) =>
            setOpenMenuMessageId(open ? message.messageId : null)
          }
        >
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={t("chat.message.moreActions")}
              title={t("chat.message.moreActions")}
              className="focus-ring grid size-7 place-items-center rounded-full text-secondary transition-colors hover:bg-subtle hover:text-primary"
            >
              <MoreHorizontal className="size-3.5" aria-hidden="true" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align={isOwn ? "end" : "start"}
            className="min-w-44"
          >
            {!message.revoked && !message.gif && isOwn ? (
              <DropdownMenuItem onSelect={() => startEdit(message)}>
                <Pencil
                  className="size-3.5 text-secondary"
                  aria-hidden="true"
                />
                <span>{t("chat.message.edit")}</span>
              </DropdownMenuItem>
            ) : null}
            {hasCopyableContent ? (
              <DropdownMenuItem
                onSelect={() => handleCopyMessage(message.content)}
              >
                <Copy className="size-3.5 text-secondary" aria-hidden="true" />
                <span>{t("chat.message.copy")}</span>
              </DropdownMenuItem>
            ) : null}
            {!message.revoked && message.seq > 0 ? (
              <DropdownMenuItem
                disabled={pinBusyMessageId === message.messageId}
                onSelect={() => void handleTogglePin(message)}
              >
                {message.pinnedAt ? (
                  <>
                    <PinOff
                      className="size-3.5 text-secondary"
                      aria-hidden="true"
                    />
                    <span>{t("chat.pin.unpin")}</span>
                  </>
                ) : (
                  <>
                    <Pin
                      className="size-3.5 text-secondary"
                      aria-hidden="true"
                    />
                    <span>{t("chat.pin.pin")}</span>
                  </>
                )}
              </DropdownMenuItem>
            ) : null}
            {hasTopItems ? <DropdownMenuSeparator /> : null}
            {!message.revoked && isOwn ? (
              <DropdownMenuItem
                onSelect={() =>
                  requestAnimationFrame(() => setRevokeTarget(message))
                }
                className="text-danger data-[highlighted]:text-danger"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                <span>{t("chat.message.revoke")}</span>
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem
              onSelect={() =>
                requestAnimationFrame(() => setHideTarget(message))
              }
            >
              <EyeOff className="size-3.5 text-secondary" aria-hidden="true" />
              <span>{t("chat.message.hideForMe")}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {!message.revoked
          ? renderReactionPicker(message, isOwn ? "right" : "left")
          : null}
      </div>
    );
  }

  const isNotFound = error instanceof ChatRequestError && error.status === 404;

  return (
    <div className="flex h-full w-full overflow-hidden bg-canvas">
      <section
        aria-label={displayName}
        onDragEnter={handleRoomDragEnter}
        onDragOver={handleRoomDragOver}
        onDragLeave={handleRoomDragLeave}
        onDrop={handleRoomDrop}
        className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-canvas"
      >
        {isDraggingImages ? (
          <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-canvas/85 p-6 backdrop-blur-xs">
            <div className="flex flex-col items-center gap-2 rounded-modal border-2 border-dashed border-brand bg-surface px-8 py-6 text-center shadow-elevated">
              <Paperclip className="size-8 text-brand" aria-hidden="true" />
              <p className="text-sm font-semibold text-primary">
                {t("chat.attachments.dropFilesHint")}
              </p>
            </div>
          </div>
        ) : null}
        <header className="z-10 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-default bg-surface px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/chat"
              aria-label={t("chat.hub.backToHub")}
              title={t("chat.hub.backToHub")}
              className="focus-ring grid size-9 shrink-0 place-items-center rounded-control text-secondary transition-colors hover:bg-subtle hover:text-primary"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
            </Link>
            <div className="relative shrink-0">
              {isSelfChat ? (
                <span className="grid size-9 place-items-center rounded-full bg-brand-soft text-brand-strong">
                  <Bookmark className="size-4" aria-hidden="true" />
                </span>
              ) : (
                <Avatar
                  name={displayName}
                  avatarUrl={peerAvatarUrl}
                  className="size-9"
                />
              )}
              <span
                aria-hidden="true"
                className={cn(
                  "absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-surface",
                  isSelfChat
                    ? realtimeConnected
                      ? "bg-success chat-live-pulse"
                      : "bg-warning"
                    : peerPresence?.status === "ONLINE"
                      ? "bg-success chat-live-pulse"
                      : "bg-secondary/40",
                )}
              />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold leading-tight text-primary">
                {displayName}
              </h1>
              <p
                className={cn(
                  "truncate text-[11px] font-medium",
                  isSelfChat
                    ? realtimeConnected
                      ? "text-success"
                      : "text-secondary"
                    : realtimeConnected && peerPresence?.status === "ONLINE"
                      ? "text-success"
                      : "text-secondary",
                )}
              >
                {isSelfChat
                  ? realtimeConnected
                    ? t("chat.room.liveStatus")
                    : t("chat.room.syncingStatus")
                  : peerPresenceText}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSearchOpen((prev) => {
                  const next = !prev;
                  if (!next) {
                    setSearchQuery("");
                    setSearchResults([]);
                    setSearchError(null);
                  }
                  return next;
                });
              }}
              aria-expanded={searchOpen}
              aria-label={t("chat.search.openButton")}
              title={t("chat.search.openButton")}
              className={cn(
                "focus-ring grid size-8 place-items-center rounded-control border transition-colors",
                searchOpen
                  ? "border-brand-soft bg-brand-soft text-brand-strong"
                  : "border-default bg-surface text-secondary hover:bg-subtle hover:text-primary",
              )}
            >
              <Search className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen((prev) => !prev)}
              aria-expanded={drawerOpen}
              className={cn(
                "focus-ring inline-flex shrink-0 items-center gap-1.5 rounded-control border px-3 py-1.5 text-xs font-medium transition-colors",
                drawerOpen
                  ? "border-brand-soft bg-brand-soft text-brand-strong"
                  : "border-default bg-surface text-secondary hover:bg-subtle hover:text-primary",
              )}
            >
              <Info className="size-4" aria-hidden="true" />
              <span>{t("chat.room.infoButton")}</span>
            </button>
          </div>
        </header>

        {searchOpen ? (
          <div className="shrink-0 border-b border-default bg-surface px-4 py-2.5 sm:px-6">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-secondary"
                  aria-hidden="true"
                />
                <Input
                  autoFocus
                  value={searchQuery}
                  onChange={(event) => {
                    const nextValue = event.target.value;
                    setSearchQuery(nextValue);
                    if (!nextValue.trim()) {
                      setSearchResults([]);
                      setSearchError(null);
                      setSearchLoading(false);
                    }
                  }}
                  placeholder={t("chat.search.placeholder")}
                  aria-label={t("chat.search.openButton")}
                  className="h-9 pl-9 pr-8 text-xs"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setSearchResults([]);
                      setSearchError(null);
                    }}
                    aria-label={t("chat.search.clear")}
                    className="focus-ring absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded text-secondary hover:bg-subtle hover:text-primary"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
              <Button
                type="button"
                variant="subtle"
                size="sm"
                onClick={() => {
                  setSearchOpen(false);
                  setSearchQuery("");
                  setSearchResults([]);
                  setSearchError(null);
                }}
              >
                {t("chat.search.close")}
              </Button>
            </div>

            {searchQuery.trim() ? (
              <div className="mt-2 max-h-48 space-y-1 overflow-y-auto rounded-card border border-default bg-canvas p-1.5">
                {searchLoading ? (
                  <p className="py-2 text-center text-xs text-secondary">
                    {t("chat.search.loading")}
                  </p>
                ) : searchError ? (
                  <p className="py-2 text-center text-xs text-danger-strong">
                    {searchError}
                  </p>
                ) : searchResults.length === 0 ? (
                  <p className="py-2 text-center text-xs text-secondary">
                    {t("chat.search.empty")}
                  </p>
                ) : (
                  searchResults.map((hit) => (
                    <button
                      key={hit.messageId}
                      type="button"
                      onClick={() => void jumpToMessage(hit.messageId)}
                      className="focus-ring flex w-full flex-col gap-0.5 rounded-control px-2.5 py-2 text-left transition-colors hover:bg-surface"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-secondary">
                        <span className="font-semibold text-primary">
                          {hit.senderDisplayName || displayName}
                        </span>
                        <span>{formatMessageTime(hit.createdAt, locale)}</span>
                      </div>
                      <p className="line-clamp-2 text-xs text-secondary">
                        {renderHighlightedSnippet(
                          hit.content ||
                            (hit.gif
                              ? t("chat.gif.fallbackLabel")
                              : t("chat.pin.attachmentFallback")),
                          searchQuery,
                        )}
                      </p>
                    </button>
                  ))
                )}
              </div>
            ) : (
              <p className="mt-1.5 text-[11px] text-secondary">
                {t("chat.search.hint")}
              </p>
            )}
          </div>
        ) : null}

        {pinnedMessages.length > 0 ? (
          <div className="shrink-0 border-b border-default bg-surface/95 px-4 py-2 sm:px-6">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => void jumpToMessage(pinnedMessages[0].messageId)}
                className="focus-ring flex min-w-0 flex-1 items-center gap-2 rounded-control px-1.5 py-1 text-left transition-colors hover:bg-subtle"
              >
                <Pin
                  className="size-3.5 shrink-0 text-brand"
                  aria-hidden="true"
                />
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="shrink-0 whitespace-nowrap text-[11px] font-bold text-brand-strong">
                    {t("chat.pin.bannerTitle")}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-xs text-primary">
                    {pinnedMessages[0].content?.trim() ||
                      (pinnedMessages[0].gif
                        ? t("chat.gif.fallbackLabel")
                        : t("chat.pin.attachmentFallback"))}
                  </span>
                </div>
              </button>

              <div className="flex shrink-0 items-center gap-1">
                {pinnedMessages.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => setPinnedListExpanded((prev) => !prev)}
                    aria-expanded={pinnedListExpanded}
                    aria-label={
                      pinnedListExpanded
                        ? t("chat.pin.collapseList")
                        : t("chat.pin.expandList")
                    }
                    className="focus-ring inline-flex items-center gap-1 rounded-control border border-default bg-canvas px-2 py-1 text-[11px] font-medium text-secondary transition-colors hover:bg-subtle hover:text-primary"
                  >
                    <span>
                      {pinnedMessages.length} {t("chat.pin.bannerCount")}
                    </span>
                    {pinnedListExpanded ? (
                      <ChevronUp className="size-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="size-3.5" aria-hidden="true" />
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={pinBusyMessageId === pinnedMessages[0].messageId}
                    onClick={() => void handleTogglePin(pinnedMessages[0])}
                    aria-label={t("chat.pin.unpin")}
                    title={t("chat.pin.unpin")}
                    className="focus-ring grid size-7 place-items-center rounded-control text-secondary transition-colors hover:bg-subtle hover:text-danger"
                  >
                    <PinOff className="size-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {pinnedListExpanded && pinnedMessages.length > 1 ? (
              <div className="mt-2 max-h-48 space-y-1 overflow-y-auto rounded-card border border-default bg-canvas p-1.5">
                {pinnedMessages.map((pinnedItem) => (
                  <div
                    key={pinnedItem.messageId}
                    className="flex items-center justify-between gap-2 rounded-control px-2 py-1.5 transition-colors hover:bg-surface"
                  >
                    <button
                      type="button"
                      onClick={() => void jumpToMessage(pinnedItem.messageId)}
                      className="focus-ring min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-[11px] font-semibold text-primary">
                        {pinnedItem.senderDisplayName || displayName} ·{" "}
                        {formatMessageTime(pinnedItem.createdAt, locale)}
                      </p>
                      <p className="truncate text-xs text-secondary">
                        {pinnedItem.content?.trim() ||
                          (pinnedItem.gif
                            ? t("chat.gif.fallbackLabel")
                            : t("chat.pin.attachmentFallback"))}
                      </p>
                    </button>
                    <button
                      type="button"
                      disabled={pinBusyMessageId === pinnedItem.messageId}
                      onClick={() => void handleTogglePin(pinnedItem)}
                      aria-label={t("chat.pin.unpin")}
                      title={t("chat.pin.unpin")}
                      className="focus-ring grid size-7 shrink-0 place-items-center rounded-control text-secondary transition-colors hover:bg-subtle hover:text-danger disabled:opacity-50"
                    >
                      <PinOff className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        <div
          style={roomAppearanceVars.style}
          className={cn(
            "relative flex flex-1 flex-col overflow-hidden",
            roomAppearanceVars.hasCustomPalette && "chat-room-has-wallpaper",
          )}
        >
          <ChatRoomWallpaperLayer
            appearance={roomAppearance}
            isDarkTheme={isDarkTheme}
          />
          <div
            ref={streamRef}
            onScroll={handleStreamScroll}
            className="chat-stream-backdrop relative z-10 flex-1 overflow-y-auto p-4 sm:p-5"
          >
            {loading ? (
              <div className="space-y-4">
                <div className="flex justify-start gap-3">
                  <Skeleton className="size-9 rounded-full" />
                  <Skeleton className="h-16 w-64 rounded-card" />
                </div>
                <div className="flex justify-end">
                  <Skeleton className="h-16 w-72 rounded-card" />
                </div>
                <div className="flex justify-start gap-3">
                  <Skeleton className="size-9 rounded-full" />
                  <Skeleton className="h-14 w-56 rounded-card" />
                </div>
              </div>
            ) : error ? (
              <div
                role="alert"
                className="mx-auto mt-8 max-w-md rounded-card border border-default bg-surface p-6 text-center shadow-card"
              >
                <AlertCircle
                  className="mx-auto size-8 text-danger"
                  aria-hidden="true"
                />
                <p className="mt-3 text-sm font-semibold text-primary">
                  {isNotFound
                    ? t("chat.room.notFound")
                    : t("chat.room.loadError")}
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {!isNotFound ? (
                    <Button variant="secondary" onClick={() => void reload()}>
                      {t("chat.dm.retry")}
                    </Button>
                  ) : null}
                  <Link
                    href="/chat"
                    className="focus-ring inline-flex min-h-9 items-center justify-center rounded-control bg-brand px-3 text-sm font-semibold text-on-brand hover:bg-brand-hover"
                  >
                    {t("chat.room.backToList")}
                  </Link>
                </div>
              </div>
            ) : (
              <>
                {loadOlderError ? (
                  <div
                    role="alert"
                    className="mx-auto mb-4 flex w-fit flex-wrap items-center justify-center gap-2 rounded-control bg-danger-soft px-3 py-2 text-xs font-medium text-danger-strong"
                  >
                    <span>{t("chat.message.loadOlderError")}</span>
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={loadingOlder}
                      onClick={() => void handleLoadOlder()}
                    >
                      {t("chat.dm.retry")}
                    </Button>
                  </div>
                ) : hasMore ? (
                  <div className="mb-4 flex justify-center">
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={loadingOlder}
                      onClick={() => void handleLoadOlder()}
                    >
                      {loadingOlder
                        ? t("chat.message.loadingOlder")
                        : t("chat.message.loadOlder")}
                    </Button>
                  </div>
                ) : null}

                <div className="mx-auto mb-4 flex w-fit items-center gap-2 rounded-card border border-default bg-surface/90 px-3.5 py-1.5 text-xs text-secondary shadow-card backdrop-blur-xs">
                  <ChatLottieIcon
                    animationData={CHAT_SPARK_LOTTIE}
                    className="size-7 shrink-0"
                  />
                  <span>
                    {isSelfChat
                      ? t("chat.room.selfNotice")
                      : t("chat.room.privacyNotice")}
                  </span>
                </div>

                {actionError ? (
                  <p
                    role="alert"
                    className="mx-auto w-fit rounded-control bg-danger-soft px-3 py-1.5 text-xs font-medium text-danger-strong"
                  >
                    {actionError}
                  </p>
                ) : null}

                {messages.length === 0 ? (
                  <div className="mx-auto mt-6 max-w-md rounded-modal border border-default bg-surface/95 px-6 py-8 text-center shadow-card">
                    <ChatLottieIcon
                      animationData={CHAT_BUBBLES_LOTTIE}
                      className="mx-auto block size-32"
                    />
                    <h2 className="mt-2 text-base font-semibold text-primary">
                      {t("chat.message.emptyTitle")}
                    </h2>
                    <p className="mt-1 text-sm text-secondary">
                      {t("chat.message.emptyDescription")}
                    </p>
                  </div>
                ) : (
                  messages.map((message, index) => {
                    const prev = index > 0 ? messages[index - 1] : null;
                    const next =
                      index < messages.length - 1 ? messages[index + 1] : null;
                    const showDateDivider =
                      !prev ||
                      dateBucketKey(prev.createdAt) !==
                        dateBucketKey(message.createdAt);

                    const isGroupedWithPrev =
                      Boolean(prev) &&
                      !showDateDivider &&
                      isSameMessageGroup(prev!, message);
                    const isGroupedWithNext =
                      Boolean(next) && isSameMessageGroup(message, next!);

                    const isOwn =
                      message.senderAccountId === profile?.accountId;
                    const isEditing = editingId === message.messageId;
                    const isConfirmed = message.seq > 0;
                    const isReadByPeer =
                      !isSelfChat &&
                      isConfirmed &&
                      effectivePeerLastReadSeq >= message.seq;
                    const isJumbo =
                      !message.revoked &&
                      !message.replyTo &&
                      isJumboEmojiMessage(message.content);
                    const isHighlighted =
                      highlightedMessageId === message.messageId;
                    const timeLabel = formatMessageTime(
                      message.createdAt,
                      locale,
                    );
                    const showStatus =
                      message.deliveryStatus === "sending" ||
                      message.deliveryStatus === "failed" ||
                      !isGroupedWithNext;

                    if (message.systemEventType) {
                      const actorLabel = isOwn
                        ? t("chat.message.you")
                        : message.senderDisplayName || displayName;
                      const systemText =
                        message.systemEventType === "ROOM_APPEARANCE_RESET"
                          ? t("chat.appearance.sysReset").replace(
                              "{actor}",
                              actorLabel,
                            )
                          : t("chat.appearance.sysUpdated").replace(
                              "{actor}",
                              actorLabel,
                            );
                      return (
                        <div
                          key={message.clientMessageId || message.messageId}
                          data-message-id={message.messageId}
                        >
                          {showDateDivider ? (
                            <div className="my-3 flex justify-center">
                              <span className="chat-appearance-pill rounded-full border border-default bg-surface px-3 py-1 text-[11px] font-semibold text-secondary shadow-card">
                                {formatDateDivider(
                                  message.createdAt,
                                  locale,
                                  t,
                                )}
                              </span>
                            </div>
                          ) : null}
                          <div className="my-2 flex justify-center px-2">
                            <div className="chat-appearance-pill inline-flex max-w-[90%] items-center gap-1.5 rounded-full border border-default/70 bg-subtle/80 px-3 py-1 text-center text-xs text-secondary">
                              <Palette
                                className="size-3.5 shrink-0 text-brand"
                                aria-hidden="true"
                              />
                              <span>{systemText}</span>
                              <span className="text-[11px] opacity-70">
                                · {timeLabel}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={message.clientMessageId || message.messageId}
                        data-message-id={message.messageId}
                        className={cn(
                          "chat-msg-enter rounded-card transition-shadow duration-300",
                          isHighlighted && "ring-2 ring-brand ring-offset-2",
                          index === 0
                            ? undefined
                            : isGroupedWithPrev
                              ? "mt-1"
                              : "mt-4",
                        )}
                      >
                        {showDateDivider ? (
                          <div className="my-3 flex justify-center">
                            <span className="chat-appearance-pill rounded-full border border-default bg-surface px-3 py-1 text-[11px] font-semibold text-secondary shadow-card">
                              {formatDateDivider(message.createdAt, locale, t)}
                            </span>
                          </div>
                        ) : null}

                        {isOwn ? (
                          <div className="group flex min-w-0 flex-col items-end">
                            {!isGroupedWithPrev ? (
                              <span className="mb-1 text-xs text-secondary">
                                {t("chat.message.you")} · {timeLabel}
                                {message.editedAt && !message.revoked
                                  ? ` · ${t("chat.message.edited")}`
                                  : ""}
                                {message.pinnedAt && !message.revoked
                                  ? ` · ${t("chat.pin.bannerTitle")}`
                                  : ""}
                              </span>
                            ) : (message.editedAt || message.pinnedAt) &&
                              !message.revoked ? (
                              <span className="mb-0.5 text-[11px] text-secondary">
                                {[
                                  message.editedAt
                                    ? t("chat.message.edited")
                                    : null,
                                  message.pinnedAt
                                    ? t("chat.pin.bannerTitle")
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </span>
                            ) : null}

                            {isEditing ? (
                              <div className="w-full max-w-[min(32rem,85%)] rounded-card border border-default bg-surface p-2.5 shadow-card">
                                <Textarea
                                  value={editingText}
                                  onChange={(event) =>
                                    setEditingText(event.target.value)
                                  }
                                  onKeyDown={(event) => {
                                    if (
                                      event.nativeEvent.isComposing ||
                                      event.keyCode === 229
                                    ) {
                                      return;
                                    }
                                    if (event.key === "Escape") {
                                      setEditingId(null);
                                    } else if (
                                      event.key === "Enter" &&
                                      !event.shiftKey
                                    ) {
                                      event.preventDefault();
                                      void saveEdit(message.messageId);
                                    }
                                  }}
                                  aria-label={t("chat.message.editPlaceholder")}
                                  className="min-h-16"
                                  maxLength={CHAT_MAX_CONTENT_CODE_POINTS}
                                />
                                <div className="mt-2 flex justify-end gap-2">
                                  <Button
                                    variant="subtle"
                                    size="sm"
                                    disabled={editingBusy}
                                    onClick={() => setEditingId(null)}
                                  >
                                    {t("chat.message.cancelEdit")}
                                  </Button>
                                  <Button
                                    size="sm"
                                    loading={editingBusy}
                                    disabled={!editingText.trim()}
                                    onClick={() =>
                                      void saveEdit(message.messageId)
                                    }
                                  >
                                    {t("chat.message.saveEdit")}
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex max-w-[85%] min-w-0 items-center justify-end gap-2 sm:max-w-[75%]">
                                {renderMessageActionBar(
                                  message,
                                  true,
                                  isConfirmed,
                                )}

                                <div className="flex min-w-0 max-w-full flex-col items-end gap-1.5">
                                  {message.revoked ||
                                  message.replyTo ||
                                  message.content?.trim() ? (
                                    <div
                                      data-flight-id={
                                        message.clientMessageId || undefined
                                      }
                                      className={cn(
                                        "max-w-full break-words whitespace-pre-wrap [overflow-wrap:anywhere]",
                                        message.revoked
                                          ? "rounded-2xl rounded-tr-sm border border-default bg-subtle px-4 py-2.5 text-sm italic leading-relaxed text-secondary shadow-card"
                                          : isJumbo
                                            ? "chat-jumbo-pop inline-block cursor-default select-text px-1 py-0.5 text-4xl leading-snug tracking-wide transition-transform duration-150 hover:scale-110"
                                            : cn(
                                                "rounded-2xl rounded-tr-sm bg-brand px-4 py-2.5 text-sm leading-relaxed text-on-brand shadow-card",
                                                getBubbleAppearanceClasses(
                                                  roomAppearance,
                                                  "outgoing",
                                                ),
                                              ),
                                      )}
                                    >
                                      {!message.revoked && message.replyTo ? (
                                        <button
                                          type="button"
                                          disabled={Boolean(
                                            message.replyTo.hiddenForMe,
                                          )}
                                          onClick={() => {
                                            if (!message.replyTo?.hiddenForMe) {
                                              void jumpToMessage(
                                                message.replyTo!.messageId,
                                              );
                                            }
                                          }}
                                          title={
                                            message.replyTo.hiddenForMe
                                              ? undefined
                                              : t("chat.message.jumpToOriginal")
                                          }
                                          className={cn(
                                            "focus-ring mb-2 block w-full rounded-control border-l-2 border-default bg-surface/15 px-2.5 py-1.5 text-left text-xs transition-colors",
                                            message.replyTo.hiddenForMe
                                              ? "cursor-default"
                                              : "hover:bg-surface/25",
                                          )}
                                        >
                                          <span className="block truncate font-semibold">
                                            {message.replyTo.senderAccountId ===
                                            profile?.accountId
                                              ? t("chat.message.you")
                                              : message.replyTo
                                                  .senderDisplayName ||
                                                displayName}
                                          </span>
                                          <span
                                            className={cn(
                                              "mt-0.5 block truncate opacity-90",
                                              (message.replyTo.revoked ||
                                                message.replyTo.hiddenForMe) &&
                                                "italic",
                                            )}
                                          >
                                            {message.replyTo.hiddenForMe
                                              ? t(
                                                  "chat.message.hiddenReplyPreview",
                                                )
                                              : message.replyTo.revoked
                                                ? t("chat.message.revoked")
                                                : message.replyTo
                                                    .contentPreview}
                                          </span>
                                        </button>
                                      ) : null}
                                      {message.revoked
                                        ? t("chat.message.revoked")
                                        : renderMessageContentWithLinks(
                                            message.content,
                                            true,
                                          )}
                                    </div>
                                  ) : null}
                                  {!message.revoked &&
                                  (message.attachments?.length ||
                                    message.localAttachments?.length) ? (
                                    <ChatImageAttachments
                                      roomId={roomId}
                                      attachments={message.attachments}
                                      localAttachments={
                                        message.localAttachments
                                      }
                                      deliveryStatus={message.deliveryStatus}
                                      align="right"
                                      onOpenLightbox={(items, activeIndex) =>
                                        setLightboxState({ items, activeIndex })
                                      }
                                    />
                                  ) : null}
                                  {!message.revoked && message.gif ? (
                                    <ChatGifMessage
                                      gif={message.gif}
                                      deliveryStatus={message.deliveryStatus}
                                      onOpenLightbox={() =>
                                        setLightboxState({
                                          items: [
                                            {
                                              id: message.gif!.gifId,
                                              url: message.gif!.url,
                                              filename:
                                                message.gif!.title ||
                                                "giphy.gif",
                                              sizeBytes: 0,
                                            },
                                          ],
                                          activeIndex: 0,
                                        })
                                      }
                                    />
                                  ) : null}
                                  {!message.revoked && message.sharedPost ? (
                                    <SharedPostCard
                                      preview={message.sharedPost}
                                      variant="message"
                                    />
                                  ) : null}
                                </div>
                              </div>
                            )}

                            {renderReactionBadges(message, "right")}

                            {showStatus ? (
                              <div className="mt-1 flex items-center gap-2 text-[11px]">
                                {message.deliveryStatus === "sending" ? (
                                  <span className="text-secondary">
                                    {t("chat.message.sending")}
                                  </span>
                                ) : message.deliveryStatus === "failed" ? (
                                  <span className="flex items-center gap-1.5 font-medium text-danger">
                                    <span>{t("chat.message.failed")}</span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void retrySend(message.clientMessageId)
                                      }
                                      className="focus-ring inline-flex items-center gap-1 rounded px-1 font-semibold underline"
                                    >
                                      <RotateCcw
                                        className="size-3"
                                        aria-hidden="true"
                                      />
                                      <span>{t("chat.message.retrySend")}</span>
                                    </button>
                                  </span>
                                ) : (
                                  <span
                                    className={cn(
                                      "inline-flex items-center gap-1 font-medium",
                                      isReadByPeer
                                        ? "text-brand"
                                        : "text-secondary",
                                    )}
                                  >
                                    {isReadByPeer ? (
                                      <CheckCheck
                                        className="size-3.5"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <Check
                                        className="size-3.5"
                                        aria-hidden="true"
                                      />
                                    )}
                                    <span>
                                      {isReadByPeer
                                        ? t("chat.message.read")
                                        : t("chat.message.sent")}
                                    </span>
                                  </span>
                                )}
                              </div>
                            ) : null}
                          </div>
                        ) : (
                          <div className="group flex min-w-0 items-start gap-3">
                            {!isGroupedWithPrev ? (
                              <Avatar
                                name={displayName}
                                avatarUrl={
                                  message.senderAvatarUrl ?? peerAvatarUrl
                                }
                                className="size-9"
                              />
                            ) : (
                              <div
                                className="w-9 shrink-0"
                                aria-hidden="true"
                              />
                            )}
                            <div className="flex min-w-0 max-w-[85%] flex-col items-start sm:max-w-[75%]">
                              {!isGroupedWithPrev ? (
                                <span className="mb-1 text-xs font-semibold text-primary">
                                  {message.senderDisplayName || displayName} ·{" "}
                                  <span className="font-normal text-secondary">
                                    {timeLabel}
                                    {message.editedAt && !message.revoked
                                      ? ` · ${t("chat.message.edited")}`
                                      : ""}
                                    {message.pinnedAt && !message.revoked
                                      ? ` · ${t("chat.pin.bannerTitle")}`
                                      : ""}
                                  </span>
                                </span>
                              ) : (message.editedAt || message.pinnedAt) &&
                                !message.revoked ? (
                                <span className="mb-0.5 text-[11px] text-secondary">
                                  {[
                                    message.editedAt
                                      ? t("chat.message.edited")
                                      : null,
                                    message.pinnedAt
                                      ? t("chat.pin.bannerTitle")
                                      : null,
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </span>
                              ) : null}
                              <div className="flex max-w-full items-center gap-2">
                                <div className="flex min-w-0 max-w-full flex-col items-start gap-1.5">
                                  {message.revoked ||
                                  message.replyTo ||
                                  message.content?.trim() ? (
                                    <div
                                      className={cn(
                                        "max-w-full break-words whitespace-pre-wrap [overflow-wrap:anywhere]",
                                        message.revoked
                                          ? "rounded-2xl rounded-tl-sm border border-default bg-subtle px-4 py-2.5 text-sm italic leading-relaxed text-secondary shadow-card"
                                          : isJumbo
                                            ? "chat-jumbo-pop inline-block cursor-default select-text px-1 py-0.5 text-4xl leading-snug tracking-wide transition-transform duration-150 hover:scale-110"
                                            : cn(
                                                "rounded-2xl rounded-tl-sm border border-default bg-surface px-4 py-2.5 text-sm leading-relaxed text-primary shadow-card",
                                                getBubbleAppearanceClasses(
                                                  roomAppearance,
                                                  "incoming",
                                                ),
                                              ),
                                      )}
                                    >
                                      {!message.revoked && message.replyTo ? (
                                        <button
                                          type="button"
                                          disabled={Boolean(
                                            message.replyTo.hiddenForMe,
                                          )}
                                          onClick={() => {
                                            if (!message.replyTo?.hiddenForMe) {
                                              void jumpToMessage(
                                                message.replyTo!.messageId,
                                              );
                                            }
                                          }}
                                          title={
                                            message.replyTo.hiddenForMe
                                              ? undefined
                                              : t("chat.message.jumpToOriginal")
                                          }
                                          className={cn(
                                            "focus-ring mb-2 block w-full rounded-control border-l-2 border-brand bg-subtle px-2.5 py-1.5 text-left text-xs transition-colors",
                                            message.replyTo.hiddenForMe
                                              ? "cursor-default"
                                              : "hover:bg-brand-soft/60",
                                          )}
                                        >
                                          <span className="block truncate font-semibold text-primary">
                                            {message.replyTo.senderAccountId ===
                                            profile?.accountId
                                              ? t("chat.message.you")
                                              : message.replyTo
                                                  .senderDisplayName ||
                                                displayName}
                                          </span>
                                          <span
                                            className={cn(
                                              "mt-0.5 block truncate text-secondary",
                                              (message.replyTo.revoked ||
                                                message.replyTo.hiddenForMe) &&
                                                "italic",
                                            )}
                                          >
                                            {message.replyTo.hiddenForMe
                                              ? t(
                                                  "chat.message.hiddenReplyPreview",
                                                )
                                              : message.replyTo.revoked
                                                ? t("chat.message.revoked")
                                                : message.replyTo
                                                    .contentPreview}
                                          </span>
                                        </button>
                                      ) : null}
                                      {message.revoked
                                        ? t("chat.message.revoked")
                                        : renderMessageContentWithLinks(
                                            message.content,
                                            false,
                                          )}
                                    </div>
                                  ) : null}
                                  {!message.revoked &&
                                  (message.attachments?.length ||
                                    message.localAttachments?.length) ? (
                                    <ChatImageAttachments
                                      roomId={roomId}
                                      attachments={message.attachments}
                                      localAttachments={
                                        message.localAttachments
                                      }
                                      deliveryStatus={message.deliveryStatus}
                                      align="left"
                                      onOpenLightbox={(items, activeIndex) =>
                                        setLightboxState({ items, activeIndex })
                                      }
                                    />
                                  ) : null}
                                  {!message.revoked && message.gif ? (
                                    <ChatGifMessage
                                      gif={message.gif}
                                      deliveryStatus={message.deliveryStatus}
                                      onOpenLightbox={() =>
                                        setLightboxState({
                                          items: [
                                            {
                                              id: message.gif!.gifId,
                                              url: message.gif!.url,
                                              filename:
                                                message.gif!.title ||
                                                "giphy.gif",
                                              sizeBytes: 0,
                                            },
                                          ],
                                          activeIndex: 0,
                                        })
                                      }
                                    />
                                  ) : null}
                                  {!message.revoked && message.sharedPost ? (
                                    <SharedPostCard
                                      preview={message.sharedPost}
                                      variant="message"
                                    />
                                  ) : null}
                                </div>

                                {renderMessageActionBar(
                                  message,
                                  false,
                                  isConfirmed,
                                )}
                              </div>

                              {renderReactionBadges(message, "left")}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </>
            )}
          </div>

          {showScrollToBottom && !loading && !error ? (
            <div className="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex justify-center">
              <button
                type="button"
                onClick={scrollToBottom}
                className="focus-ring chat-msg-enter pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-default bg-surface px-3.5 py-1.5 text-xs font-semibold text-primary shadow-elevated transition-transform hover:bg-subtle active:scale-95"
              >
                <ArrowDown className="size-3.5 text-brand" aria-hidden="true" />
                <span>{t("chat.message.scrollToBottom")}</span>
              </button>
            </div>
          ) : null}
        </div>

        <ChatTypingIndicator
          typingUsers={typingUsers}
          fallbackName={displayName}
        />

        <div className="shrink-0 border-t border-default bg-canvas px-4 py-2.5 sm:px-5">
          {jumpNotice ? (
            <p
              role="status"
              className="mb-2 flex items-center gap-1.5 rounded-control bg-brand-soft px-3 py-1.5 text-xs font-medium text-brand-strong"
            >
              <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
              <span>{jumpNotice}</span>
            </p>
          ) : null}
          {composerError ? (
            <p
              role="alert"
              className="mb-2 rounded-control bg-danger-soft px-3 py-1.5 text-xs font-medium text-danger-strong"
            >
              {composerError}
            </p>
          ) : null}

          <div className="relative rounded-modal border border-default bg-surface px-2.5 py-2 shadow-card focus-within:border-brand">
            <ChatEmojiPicker
              open={emojiPickerOpen}
              triggerRef={emojiTriggerRef}
              onSelect={handleInsertEmoji}
              onClose={() => setEmojiPickerOpen(false)}
            />
            <ChatGifPicker
              open={gifPickerOpen}
              triggerRef={gifTriggerRef}
              onSelect={(gifItem) => void handleSelectGif(gifItem)}
              onClose={() => setGifPickerOpen(false)}
            />

            {replyTarget ? (
              <div className="mb-2 flex items-center justify-between gap-2 rounded-control border-l-2 border-brand bg-subtle px-3 py-1.5 text-xs">
                <div className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-primary">
                    {t("chat.message.replyingTo")}{" "}
                    {replyTarget.senderDisplayName || displayName}
                  </span>
                  <span className="block truncate text-secondary">
                    {replyTarget.contentPreview}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyState(null)}
                  title={t("chat.message.cancelReply")}
                  aria-label={t("chat.message.cancelReply")}
                  className="focus-ring grid size-6 shrink-0 place-items-center rounded-control text-secondary hover:bg-surface hover:text-primary"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : null}

            {pendingImages.length > 0 ? (
              <div className="mb-2 flex flex-wrap gap-2 rounded-control bg-subtle p-2">
                {pendingImages.map((pendingItem) =>
                  pendingItem.mediaKind === "IMAGE" ? (
                    <div
                      key={pendingItem.localId}
                      className="group/preview relative size-16 overflow-hidden rounded-control border border-default bg-surface shadow-card"
                      title={`${pendingItem.originalFilename} (${formatAttachmentFileSize(pendingItem.sizeBytes)})`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={pendingItem.previewUrl}
                        alt={pendingItem.originalFilename}
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => removePendingImage(pendingItem.localId)}
                        title={t("chat.attachments.removeFile")}
                        aria-label={`${t("chat.attachments.removeFile")}: ${pendingItem.originalFilename}`}
                        className="focus-ring absolute right-1 top-1 grid size-5 place-items-center rounded-full bg-black/70 text-white transition-colors hover:bg-black"
                      >
                        <X className="size-3" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <div
                      key={pendingItem.localId}
                      className="relative flex h-16 max-w-[210px] items-center gap-2 rounded-control border border-default bg-surface pl-2.5 pr-7 shadow-card"
                      title={`${pendingItem.originalFilename} (${formatAttachmentFileSize(pendingItem.sizeBytes)})`}
                    >
                      <div className="grid size-8 shrink-0 place-items-center rounded-control bg-brand-soft text-brand-strong">
                        <FileText className="size-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-primary">
                          {pendingItem.originalFilename}
                        </p>
                        <p className="text-[11px] text-secondary">
                          {formatAttachmentFileSize(pendingItem.sizeBytes)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removePendingImage(pendingItem.localId)}
                        title={t("chat.attachments.removeFile")}
                        aria-label={`${t("chat.attachments.removeFile")}: ${pendingItem.originalFilename}`}
                        className="focus-ring absolute right-1 top-1 grid size-5 place-items-center rounded-full bg-black/70 text-white transition-colors hover:bg-black"
                      >
                        <X className="size-3" aria-hidden="true" />
                      </button>
                    </div>
                  ),
                )}
              </div>
            ) : null}

            <div className="flex items-end gap-2">
              <input
                ref={imageInputRef}
                type="file"
                accept={CHAT_ATTACHMENT_INPUT_ACCEPT}
                multiple
                className="hidden"
                onChange={(event) => {
                  const selectedFiles = event.target.files
                    ? Array.from(event.target.files)
                    : [];
                  event.target.value = "";
                  if (selectedFiles.length > 0) {
                    void addCandidateImageFiles(selectedFiles);
                  }
                }}
              />

              <ChatComposerActionMenu
                disabled={Boolean(error)}
                attachDisabled={
                  pendingImages.length >= CHAT_MAX_ATTACHMENTS_PER_MESSAGE
                }
                gifPickerOpen={gifPickerOpen}
                gifTriggerRef={gifTriggerRef}
                onPickAttachment={() => {
                  setEmojiPickerOpen(false);
                  setGifPickerOpen(false);
                  imageInputRef.current?.click();
                }}
                onToggleGifPicker={() => {
                  setEmojiPickerOpen(false);
                  setGifPickerOpen((previousOpen) => !previousOpen);
                }}
              />

              <button
                ref={emojiTriggerRef}
                type="button"
                disabled={Boolean(error)}
                onClick={() => {
                  setGifPickerOpen(false);
                  setEmojiPickerOpen((prev) => !prev);
                }}
                title={t("chat.emoji.openPicker")}
                aria-label={t("chat.emoji.openPicker")}
                aria-expanded={emojiPickerOpen}
                aria-haspopup="dialog"
                className={cn(
                  "focus-ring grid size-9 shrink-0 place-items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                  emojiPickerOpen
                    ? "bg-brand-soft text-brand-strong"
                    : "text-secondary hover:bg-subtle hover:text-primary",
                )}
              >
                <Smile className="size-[18px]" aria-hidden="true" />
              </button>

              <div className="min-w-0 flex-1">
                <SmoothCaretTextarea
                  textareaRef={textareaRef}
                  caretHandleRef={caretHandleRef}
                  value={composerText}
                  onPaste={handleComposerPaste}
                  onChange={(event) => {
                    const nextText = event.target.value;
                    setComposerText(nextText);
                    if (composerError) setComposerError(null);
                    if (nextText.trim()) {
                      notifyTyping();
                    } else {
                      stopTyping();
                    }
                  }}
                  onKeyDown={(event) => {
                    if (
                      event.nativeEvent.isComposing ||
                      event.keyCode === 229
                    ) {
                      return;
                    }
                    if (event.key === "Escape" && replyTarget) {
                      event.preventDefault();
                      setReplyState(null);
                      return;
                    }
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      void handleSend();
                    }
                  }}
                  rows={1}
                  disabled={Boolean(error)}
                  aria-label={t("chat.composer.inputLabel")}
                  placeholder={
                    isSelfChat
                      ? t("chat.composer.selfPlaceholder")
                      : `${t("chat.composer.placeholder")} ${displayName}...`
                  }
                  className="max-h-36 min-h-9 w-full resize-none overflow-y-auto bg-transparent py-2 text-sm leading-5 text-primary placeholder:text-secondary focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                />
              </div>

              <div className="shrink-0">
                {composerText.trim().length === 0 &&
                pendingImages.length === 0 ? (
                  <span ref={quickLikeRef} className="inline-flex">
                    <Button
                      variant="subtle"
                      size="sm"
                      disabled={Boolean(error)}
                      onClick={handleQuickLike}
                      title={t("chat.composer.quickLike")}
                      aria-label={t("chat.composer.quickLike")}
                      className="h-9 px-2.5 text-lg leading-none transition-transform active:scale-90"
                    >
                      <span aria-hidden="true">👍</span>
                    </Button>
                  </span>
                ) : (
                  <Button
                    size="sm"
                    disabled={Boolean(error)}
                    onClick={() => void handleSend()}
                    className="h-9 px-3"
                  >
                    <span>{t("chat.composer.send")}</span>
                    <Send className="size-3.5" aria-hidden="true" />
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      <DirectMessageInfoDrawer
        open={drawerOpen}
        room={room}
        displayName={displayName}
        email={peerEmail}
        avatarUrl={peerAvatarUrl}
        unreadCount={room?.unreadCount ?? 0}
        refreshKey={`${room?.lastSeq ?? 0}:${messages.length}:${messages.filter((message) => message.revoked).length}`}
        onOpenLightbox={(items, activeIndex) =>
          setLightboxState({ items, activeIndex })
        }
        onClose={() => setDrawerOpen(false)}
        onMarkAllRead={async () => {
          await markAllRead();
          await reloadRooms();
        }}
        onRefresh={async () => {
          await refresh();
          await reloadRooms();
        }}
        onOpenAppearance={() => setAppearanceDialogOpen(true)}
      />

      <ChatAppearanceDialog
        open={appearanceDialogOpen}
        roomId={roomId}
        currentAppearance={roomAppearance}
        isDarkTheme={isDarkTheme}
        onOpenChange={setAppearanceDialogOpen}
        onSaved={applyRoomAppearance}
      />

      <Dialog
        open={revokeTarget !== null}
        onOpenChange={(next) => {
          if (!next) setRevokeTarget(null);
        }}
      >
        <DialogContent>
          <DialogTitle>{t("chat.message.revokeTitle")}</DialogTitle>
          <DialogDescription>
            {t("chat.message.revokeDescription")}
          </DialogDescription>
          <div className="mt-5 flex justify-end gap-2">
            <Button
              variant="secondary"
              disabled={revoking}
              onClick={() => setRevokeTarget(null)}
            >
              {t("common.cancel")}
            </Button>
            <Button
              variant="danger"
              loading={revoking}
              onClick={() => void confirmRevoke()}
            >
              {t("chat.message.revokeConfirm")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={hideTarget !== null}
        onOpenChange={(next) => {
          if (!next) setHideTarget(null);
        }}
      >
        <DialogContent>
          <DialogTitle>{t("chat.message.hideForMeTitle")}</DialogTitle>
          <DialogDescription>
            {t("chat.message.hideForMeDescription")}
          </DialogDescription>
          <div className="mt-5 flex justify-end gap-2">
            <Button
              variant="secondary"
              disabled={hiding}
              onClick={() => setHideTarget(null)}
            >
              {t("common.cancel")}
            </Button>
            <Button
              variant="danger"
              loading={hiding}
              onClick={() => void confirmHideForMe()}
            >
              {t("chat.message.hideForMeConfirm")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <ChatImageLightbox
        items={lightboxState?.items ?? []}
        activeIndex={lightboxState?.activeIndex ?? 0}
        onIndexChange={(nextIndex) =>
          setLightboxState((prev) =>
            prev ? { ...prev, activeIndex: nextIndex } : null,
          )
        }
        onClose={() => setLightboxState(null)}
      />
    </div>
  );
}
