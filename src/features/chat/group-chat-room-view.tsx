"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  AtSign,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Code2,
  Copy,
  Eye,
  EyeOff,
  FileText,
  Info,
  Link2,
  Lock,
  LogOut,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Pin,
  PinOff,
  Reply,
  RotateCcw,
  Palette,
  Search,
  Send,
  ShieldCheck,
  Smile,
  SmilePlus,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { useToast } from "@/src/components/providers/toast-provider";
import { Avatar } from "@/src/components/ui/avatar";
import { Badge } from "@/src/components/ui/badge";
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
import { EmptyState } from "@/src/components/ui/empty-state";
import { Input, Textarea } from "@/src/components/ui/input";
import { Skeleton } from "@/src/components/ui/skeleton";
import { useAuth } from "@/src/features/auth/auth-provider";
import { SharedPostCard } from "@/src/features/channels/shared-post-card";
import { useSharedProjectDirectory } from "@/src/features/projects/project-directory-provider";
import { cn } from "@/src/lib/utils";
import {
  CHAT_MAX_CONTENT_CODE_POINTS,
  ChatRequestError,
  chatApi,
  countCodePoints,
  publishChatDmRoomsChanged,
} from "./chat-service";
import { ChatCodeText } from "./chat-code-text";
import { ChatEmojiPicker } from "./chat-emoji-picker";
import { isJumboEmojiMessage } from "./chat-emoji-utils";
import { ChatGifMessage } from "./chat-gif-message";
import { ChatGifPicker } from "./chat-gif-picker";
import { GroupAvatar } from "./group-avatar";
import {
  ChatImageAttachments,
  ChatImageLightbox,
  type LightboxImageItem,
} from "./chat-image-attachments";
import {
  CHAT_ATTACHMENT_INPUT_ACCEPT,
  CHAT_MAX_ATTACHMENTS_PER_MESSAGE,
  createPendingAttachment,
  formatAttachmentFileSize,
  revokePendingImagePreview,
  validateChatAttachmentFile,
} from "./chat-media-upload";
import {
  groupChatApi,
  publishChatGroupsChanged,
} from "./group-chat-service";
import { GroupInfoDrawer } from "./group-info-drawer";
import type {
  ChatGroupDetail,
  ChatGroupJoinPreview,
  ChatJoinRequest,
  ChatWsEventPayload,
} from "./group-types";
import { ChatReactionBadges } from "./chat-reaction-badges";
import {
  ChatReactionPicker,
  findReactionAnimationTarget,
  launchReactionFlyAnimation,
} from "./chat-reaction-picker";
import { TransferAdminDialog } from "./transfer-admin-dialog";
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
  ChatSystemEventType,
  LocalChatMessage,
  LocalPendingImageAttachment,
} from "./types";
import { useChatRoomAppearance } from "./use-chat-room-appearance";
import { truncateReplyPreview, useChatMessages } from "./use-chat-messages";
import { useChatPresence } from "./use-chat-presence";
import { useChatTyping } from "./use-chat-typing";
import { ChatTypingIndicator } from "./chat-typing-indicator";
import { useChatWebSocket } from "./use-chat-websocket";

function dateBucketKey(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatDateDivider(
  iso: string,
  locale: "en" | "vi",
  todayLabel: string,
  yesterdayLabel: string,
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const todayKey = dateBucketKey(now.toISOString());
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const key = dateBucketKey(iso);
  if (key === todayKey) return todayLabel;
  if (key === dateBucketKey(yesterday.toISOString())) return yesterdayLabel;
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "vi-VN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function formatTime(iso: string, locale: "en" | "vi"): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function renderHighlightedSnippet(text: string, query: string): React.ReactNode {
  const trimmed = query.trim();
  if (!trimmed) return text;
  const lowerText = text.toLowerCase();
  const lowerQuery = trimmed.toLowerCase();
  const idx = lowerText.indexOf(lowerQuery);
  if (idx < 0) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="rounded bg-brand-soft px-0.5 font-semibold text-brand-strong">
        {text.slice(idx, idx + trimmed.length)}
      </mark>
      {text.slice(idx + trimmed.length)}
    </>
  );
}

const MESSAGE_URL_SPLIT_REGEX = /(https?:\/\/[^\s<>"']+)/gi;
const MESSAGE_URL_TRAILING_PUNCTUATION_REGEX = /[.,;:!?)]+$/;
const MENTION_ALL_REGEX = /(?:^|\s)@(all|everyone)(?=\s|$|[.,!?;:])/i;

interface MentionTriggerMatch {
  start: number;
  end: number;
  query: string;
}

type GroupMentionCandidate =
  | { kind: "all" }
  | {
      kind: "member";
      accountId: string;
      displayName: string;
      avatarUrl: string | null;
      roomRole: string;
    };

function extractActiveMentionTrigger(
  text: string,
  cursorPos: number,
): MentionTriggerMatch | null {
  if (cursorPos < 0 || cursorPos > text.length) return null;
  const beforeCursor = text.slice(0, cursorPos);
  const atIndex = beforeCursor.lastIndexOf("@");
  if (atIndex < 0) return null;
  if (atIndex > 0 && !/\s/.test(beforeCursor[atIndex - 1])) {
    return null;
  }
  const query = beforeCursor.slice(atIndex + 1);
  if (/[\n\r]/.test(query) || query.length > 40) {
    return null;
  }
  // Allow at most 2 spaces inside a multi-word member display name query
  if ((query.match(/ /g) ?? []).length > 2) {
    return null;
  }
  return { start: atIndex, end: cursorPos, query };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function resolveMessageMentions(
  text: string,
  trackedMentions: Map<string, string>,
  members: Array<{
    accountId: string;
    displayName?: string | null;
    status: string;
  }>,
  selfAccountId?: string | null,
): { mentionedAccountIds: string[]; mentionAll: boolean } {
  const mentionAll = MENTION_ALL_REGEX.test(text);
  const lowerText = text.toLowerCase();
  const activeMembers = members.filter(
    (m) => m.status === "ACTIVE" && m.accountId !== selfAccountId,
  );
  const activeById = new Map(activeMembers.map((m) => [m.accountId, m]));
  const ids = new Set<string>();

  for (const [accountId, label] of trackedMentions.entries()) {
    if (!activeById.has(accountId)) continue;
    if (lowerText.includes(`@${label.toLowerCase()}`)) {
      ids.add(accountId);
    }
  }
  for (const member of activeMembers) {
    const label = member.displayName?.trim();
    if (!label) continue;
    if (lowerText.includes(`@${label.toLowerCase()}`)) {
      ids.add(member.accountId);
    }
  }

  return {
    mentionedAccountIds: Array.from(ids),
    mentionAll,
  };
}

function renderTextWithMentionHighlights(
  text: string,
  isOwn: boolean,
  mentionTokens: string[],
): React.ReactNode {
  if (!text || mentionTokens.length === 0) return text;
  const sortedTokens = [...mentionTokens]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  if (sortedTokens.length === 0) return text;
  const pattern = new RegExp(
    `(${sortedTokens.map((token) => escapeRegExp(token)).join("|")})`,
    "gi",
  );
  const parts = text.split(pattern);
  const mentionClass = isOwn
    ? "rounded bg-white/20 px-1 py-0.5 font-semibold text-white"
    : "rounded bg-brand-soft px-1 py-0.5 font-semibold text-brand-strong";

  return parts.map((segment, idx) => {
    if (!segment) return null;
    const isMatch = sortedTokens.some(
      (token) => token.toLowerCase() === segment.toLowerCase(),
    );
    if (isMatch) {
      return (
        <span key={idx} className={mentionClass}>
          {segment}
        </span>
      );
    }
    return <Fragment key={idx}>{segment}</Fragment>;
  });
}

function renderMessageContentWithLinks(
  content: string | null | undefined,
  isOwn: boolean,
  mentionTokens: string[] = [],
): React.ReactNode {
  if (!content) return null;
  if (content.includes("`")) {
    return (
      <ChatCodeText
        content={content}
        tone={isOwn ? "on-brand" : "surface"}
      />
    );
  }
  const parts = content.split(MESSAGE_URL_SPLIT_REGEX);
  const linkClass = isOwn
    ? "break-all underline decoration-on-brand/70 underline-offset-2 hover:decoration-on-brand"
    : "break-all font-medium text-brand-strong underline decoration-brand/50 underline-offset-2 hover:decoration-brand";

  return parts.map((part, index) => {
    if (!part) return null;
    if (!/^https?:\/\//i.test(part)) {
      return (
        <Fragment key={index}>
          {renderTextWithMentionHighlights(part, isOwn, mentionTokens)}
        </Fragment>
      );
    }
    const trailingMatch = part.match(MESSAGE_URL_TRAILING_PUNCTUATION_REGEX);
    const trailing = trailingMatch ? trailingMatch[0] : "";
    const cleanUrl = trailing ? part.slice(0, -trailing.length) : part;
    if (!cleanUrl) {
      return <Fragment key={index}>{part}</Fragment>;
    }

    let internalPath: string | null = null;
    try {
      const parsed = new URL(cleanUrl);
      if (
        typeof window !== "undefined" &&
        parsed.origin === window.location.origin
      ) {
        internalPath = `${parsed.pathname}${parsed.search}${parsed.hash}`;
      }
    } catch {
      internalPath = null;
    }

    return (
      <Fragment key={index}>
        {internalPath ? (
          <Link href={internalPath} className={linkClass}>
            {cleanUrl}
          </Link>
        ) : (
          <a
            href={cleanUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={linkClass}
          >
            {cleanUrl}
          </a>
        )}
        {trailing}
      </Fragment>
    );
  });
}

function formatSystemEventText(
  eventType: ChatSystemEventType,
  actorName: string,
  targetName: string,
  t: ReturnType<typeof useI18n>["t"],
): string {
  switch (eventType) {
    case "MEMBER_ADDED":
      return t("chat.group.sysMemberAdded")
        .replace("{actor}", actorName)
        .replace("{target}", targetName);
    case "MEMBER_JOINED_BY_LINK":
      return t("chat.group.sysJoinedByLink").replace("{target}", targetName);
    case "MEMBER_APPROVED":
      return t("chat.group.sysMemberApproved")
        .replace("{actor}", actorName)
        .replace("{target}", targetName);
    case "MEMBER_LEFT":
      return t("chat.group.sysMemberLeft").replace("{actor}", actorName);
    case "MEMBER_REMOVED":
      return t("chat.group.sysMemberRemoved")
        .replace("{actor}", actorName)
        .replace("{target}", targetName);
    case "ADMIN_TRANSFERRED":
      return t("chat.group.sysAdminTransferred")
        .replace("{actor}", actorName)
        .replace("{target}", targetName);
    case "GROUP_ARCHIVED":
      return t("chat.group.sysGroupArchived").replace("{actor}", actorName);
    case "ROOM_APPEARANCE_UPDATED":
      return t("chat.appearance.sysUpdated").replace("{actor}", actorName);
    case "ROOM_APPEARANCE_RESET":
      return t("chat.appearance.sysReset").replace("{actor}", actorName);
    default:
      return actorName;
  }
}

function renderSystemEventIcon(eventType: ChatSystemEventType): React.ReactNode {
  switch (eventType) {
    case "MEMBER_ADDED":
    case "MEMBER_APPROVED":
      return <UserPlus className="size-3.5 shrink-0 text-brand" aria-hidden="true" />;
    case "MEMBER_JOINED_BY_LINK":
      return <Link2 className="size-3.5 shrink-0 text-brand" aria-hidden="true" />;
    case "MEMBER_LEFT":
      return <LogOut className="size-3.5 shrink-0 text-secondary" aria-hidden="true" />;
    case "MEMBER_REMOVED":
      return <UserMinus className="size-3.5 shrink-0 text-danger" aria-hidden="true" />;
    case "ADMIN_TRANSFERRED":
      return (
        <ShieldCheck
          className="size-3.5 shrink-0 text-warning-strong"
          aria-hidden="true"
        />
      );
    case "GROUP_ARCHIVED":
      return <Archive className="size-3.5 shrink-0 text-secondary" aria-hidden="true" />;
    case "ROOM_APPEARANCE_UPDATED":
    case "ROOM_APPEARANCE_RESET":
      return <Palette className="size-3.5 shrink-0 text-brand" aria-hidden="true" />;
    default:
      return <Users className="size-3.5 shrink-0 text-brand" aria-hidden="true" />;
  }
}

export function GroupChatRoomView({
  projectId,
  groupId,
}: {
  projectId: string | null;
  groupId: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const deepLinkMessageId = searchParams.get("messageId");
  const { locale, t } = useI18n();
  const { toast } = useToast();
  const { accessToken, profile } = useAuth();
  const directory = useSharedProjectDirectory();

  const [group, setGroup] = useState<ChatGroupDetail | null>(null);
  const [groupLoading, setGroupLoading] = useState(true);
  const [groupError, setGroupError] = useState<unknown>(null);
  const [joinPreview, setJoinPreview] = useState<ChatGroupJoinPreview | null>(null);
  const [joinPreviewForbidden, setJoinPreviewForbidden] = useState(false);
  const [joiningBusy, setJoiningBusy] = useState(false);
  const [joinActionError, setJoinActionError] = useState<string | null>(null);
  const [joinRequests, setJoinRequests] = useState<ChatJoinRequest[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferMode, setTransferMode] = useState<
    "transfer-and-leave" | "transfer-only"
  >("transfer-and-leave");
  const handledDeepLinkMessageRef = useRef<string | null>(null);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [leavingBusy, setLeavingBusy] = useState(false);
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);
  const [archivingBusy, setArchivingBusy] = useState(false);

  const [composerText, setComposerText] = useState("");
  const [composerError, setComposerError] = useState<string | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [gifOpen, setGifOpen] = useState(false);
  const [pendingAttachmentsState, setPendingAttachmentsState] = useState<{
    roomId: string;
    items: LocalPendingImageAttachment[];
  }>({ roomId: groupId, items: [] });
  const pendingAttachments = useMemo(
    () =>
      pendingAttachmentsState.roomId === groupId
        ? pendingAttachmentsState.items
        : [],
    [pendingAttachmentsState, groupId],
  );
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [lightboxState, setLightboxState] = useState<{
    items: LightboxImageItem[];
    activeIndex: number;
  } | null>(null);
  const [pinnedMessagesState, setPinnedMessagesState] = useState<{
    roomId: string;
    items: ChatMessage[];
  }>({ roomId: groupId, items: [] });
  const pinnedMessages = useMemo(
    () =>
      pinnedMessagesState.roomId === groupId ? pinnedMessagesState.items : [],
    [pinnedMessagesState, groupId],
  );
  const [pinnedListExpanded, setPinnedListExpanded] = useState(false);
  const [pinBusyMessageId, setPinBusyMessageId] = useState<string | null>(null);
  const [composerMentionTrigger, setComposerMentionTrigger] =
    useState<MentionTriggerMatch | null>(null);
  const [composerMentionIndex, setComposerMentionIndex] = useState(0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [editingBusy, setEditingBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [replyTarget, setReplyTarget] = useState<ChatMessageReplyPreview | null>(
    null,
  );
  const [reactionPickerMessageId, setReactionPickerMessageId] = useState<
    string | null
  >(null);
  const [jumpNotice, setJumpNotice] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<LocalChatMessage | null>(
    null,
  );
  const [revoking, setRevoking] = useState(false);
  const [hideTarget, setHideTarget] = useState<LocalChatMessage | null>(null);
  const [hiding, setHiding] = useState(false);
  const [openMenuMessageId, setOpenMenuMessageId] = useState<string | null>(
    null,
  );
  const [openingDmAccountId, setOpeningDmAccountId] = useState<string | null>(
    null,
  );
  const [seenModalSeq, setSeenModalSeq] = useState<number | null>(null);
  const [revokedNotice, setRevokedNotice] = useState<string | null>(null);
  const [linksRefreshKey, setLinksRefreshKey] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchSenderId, setSearchSenderId] = useState("");
  const [searchFromDate, setSearchFromDate] = useState("");
  const [searchToDate, setSearchToDate] = useState("");
  const [searchResults, setSearchResults] = useState<ChatMessage[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchNotice, setSearchNotice] = useState<string | null>(null);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(
    null,
  );

  const streamRef = useRef<HTMLDivElement | null>(null);
  const composerBoxRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);
  const pendingAttachmentsRef = useRef<LocalPendingImageAttachment[]>([]);
  const composerMentionMapRef = useRef<Map<string, string>>(new Map());
  const refreshPinnedMessagesRef = useRef<(() => void) | null>(null);
  const shouldAutoScrollRef = useRef(true);
  const emojiTriggerRef = useRef<HTMLButtonElement | null>(null);
  const gifTriggerRef = useRef<HTMLButtonElement | null>(null);
  const applyRealtimeMessageRef = useRef<
    ((incoming: ChatMessage, markReadIfVisible?: boolean) => void) | null
  >(null);
  const applyRealtimeReactionRef = useRef<
    ((event: ChatMessageReactionChangedEvent) => void) | null
  >(null);
  const applyHiddenMessageForMeRef = useRef<((messageId: string) => void) | null>(
    null,
  );
  const refreshMessagesRef = useRef<(() => Promise<void>) | null>(null);
  const handleTypingEventRef = useRef<
    ((payload: ChatWsEventPayload) => void) | null
  >(null);
  const clearTypingUserRef = useRef<((accountId: string) => void) | null>(null);

  function handleInsertEmoji(emoji: string) {
    setComposerText((prev) => prev + emoji);
    if (composerError) setComposerError(null);
  }

  const currentProjectName = useMemo(() => {
    if (!projectId) return null;
    const found = directory.projects.find((p) => p.id === projectId);
    return found ? `${found.projectKey} · ${found.name}` : null;
  }, [directory.projects, projectId]);

  const selfMember = useMemo(
    () =>
      group?.members.find((m) => m.accountId === profile?.accountId) ?? null,
    [group?.members, profile?.accountId],
  );
  const isAdmin = selfMember?.roomRole === "ADMIN";

  const memberRoleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of group?.members ?? []) {
      map.set(m.accountId, m.roomRole);
    }
    return map;
  }, [group?.members]);

  const memberNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of group?.members ?? []) {
      if (m.displayName) {
        map.set(m.accountId, m.displayName);
      }
    }
    return map;
  }, [group?.members]);

  const mentionCandidates = useMemo<GroupMentionCandidate[]>(() => {
    if (!composerMentionTrigger) return [];
    const q = composerMentionTrigger.query.trim().toLowerCase();
    const list: GroupMentionCandidate[] = [];
    if (
      !q ||
      "all".includes(q) ||
      "everyone".includes(q) ||
      "tất cả".includes(q)
    ) {
      list.push({ kind: "all" });
    }
    for (const m of group?.members ?? []) {
      if (m.status !== "ACTIVE" || m.accountId === profile?.accountId) {
        continue;
      }
      const name = (m.displayName || m.accountId.slice(0, 8)).trim();
      if (!q || name.toLowerCase().includes(q)) {
        list.push({
          kind: "member",
          accountId: m.accountId,
          displayName: name,
          avatarUrl: m.avatarUrl ?? null,
          roomRole: m.roomRole,
        });
      }
    }
    return list.slice(0, 8);
  }, [composerMentionTrigger, group?.members, profile?.accountId]);

  const safeMentionIndex =
    mentionCandidates.length === 0
      ? 0
      : Math.min(composerMentionIndex, mentionCandidates.length - 1);

  const seenModalReaders = useMemo(() => {
    if (seenModalSeq === null) return [];
    return (group?.members ?? []).filter(
      (m) =>
        m.accountId !== profile?.accountId &&
        m.status === "ACTIVE" &&
        m.lastReadSeq >= seenModalSeq,
    );
  }, [group?.members, profile?.accountId, seenModalSeq]);

  const loadGroup = useCallback(async () => {
    if (!accessToken || !groupId) return;
    try {
      const detail = await groupChatApi.getGroupDetail(projectId, groupId);
      setGroup(detail);
      setGroupError(null);
      setJoinPreview(null);
      setJoinPreviewForbidden(false);
    } catch (err) {
      setGroupError(err);
    } finally {
      setGroupLoading(false);
    }
  }, [accessToken, projectId, groupId]);

  const loadJoinRequests = useCallback(async () => {
    if (!accessToken || !groupId || !isAdmin) {
      return;
    }
    try {
      const items = await groupChatApi.listJoinRequests(projectId, groupId);
      setJoinRequests(Array.isArray(items) ? items : []);
    } catch {
      setJoinRequests([]);
    }
  }, [accessToken, projectId, groupId, isAdmin]);

  useEffect(() => {
    if (!accessToken || !groupId) return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        setJoinPreviewForbidden(false);
        setReplyTarget(null);
        setReactionPickerMessageId(null);
        setOpenMenuMessageId(null);
      }
    });
    void groupChatApi
      .getGroupDetail(projectId, groupId)
      .then((detail) => {
        if (!cancelled) {
          setGroup(detail);
          setGroupError(null);
          setJoinPreview(null);
          setJoinPreviewForbidden(false);
        }
      })
      .catch(async (err) => {
        if (cancelled) return;
        if (err instanceof ChatRequestError && err.status === 403) {
          setJoinPreviewForbidden(true);
        } else if (err instanceof ChatRequestError && err.status === 404) {
          try {
            const preview = await groupChatApi.getJoinPreview(projectId, groupId);
            if (!cancelled) {
              setJoinPreview(preview);
            }
          } catch (previewErr) {
            if (
              !cancelled &&
              previewErr instanceof ChatRequestError &&
              previewErr.status === 403
            ) {
              setJoinPreviewForbidden(true);
            }
          }
        }
        if (!cancelled) {
          setGroupError(err);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setGroupLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [accessToken, projectId, groupId]);

  useEffect(() => {
    if (!accessToken || !groupId || !isAdmin) {
      return;
    }
    let cancelled = false;
    void groupChatApi
      .listJoinRequests(projectId, groupId)
      .then((items) => {
        if (!cancelled) {
          setJoinRequests(Array.isArray(items) ? items : []);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setJoinRequests([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [accessToken, projectId, groupId, isAdmin]);

  const [appearanceDialogOpen, setAppearanceDialogOpen] = useState(false);
  const {
    appearance: roomAppearance,
    isDarkTheme,
    applyAppearance: applyRoomAppearance,
  } = useChatRoomAppearance(group && !groupError ? groupId : null);
  const roomAppearanceVars = useMemo(
    () => resolveRoomAppearanceVars(roomAppearance, isDarkTheme),
    [roomAppearance, isDarkTheme],
  );
  const applyRoomAppearanceRef = useRef(applyRoomAppearance);
  useEffect(() => {
    applyRoomAppearanceRef.current = applyRoomAppearance;
  }, [applyRoomAppearance]);

  const handleRoomWsEvent = useCallback(
    (payload: ChatWsEventPayload) => {
      if (
        payload.eventType === "TYPING_STARTED" ||
        payload.eventType === "TYPING_STOPPED"
      ) {
        handleTypingEventRef.current?.(payload);
        return;
      }
      if (payload.eventType === "ROOM_APPEARANCE_UPDATED") {
        const nextAppearance = payload.data as ChatRoomAppearance | null;
        if (nextAppearance?.roomId === groupId) {
          applyRoomAppearanceRef.current(nextAppearance);
        }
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
          if (incoming.sharedPostId && !incoming.sharedPost && !incoming.revoked) {
            void refreshMessagesRef.current?.();
          }
        } else {
          void refreshMessagesRef.current?.();
        }
        if (
          payload.eventType === "MESSAGE_PINNED" ||
          payload.eventType === "MESSAGE_UNPINNED" ||
          payload.eventType === "MESSAGE_REVOKED"
        ) {
          refreshPinnedMessagesRef.current?.();
        }
        if (
          incoming?.messageId &&
          (payload.eventType === "MESSAGE_UPDATED" ||
            payload.eventType === "MESSAGE_REVOKED")
        ) {
          setPinnedMessagesState((prev) => {
            if (prev.roomId !== groupId) return prev;
            const hasMatch = prev.items.some(
              (item) => item.messageId === incoming.messageId,
            );
            if (!hasMatch) return prev;
            if (payload.eventType === "MESSAGE_REVOKED") {
              return {
                roomId: prev.roomId,
                items: prev.items.filter(
                  (item) => item.messageId !== incoming.messageId,
                ),
              };
            }
            return {
              roomId: prev.roomId,
              items: prev.items.map((item) =>
                item.messageId === incoming.messageId ? incoming : item,
              ),
            };
          });
          setReplyTarget((currentReply) => {
            if (currentReply?.messageId !== incoming.messageId) {
              return currentReply;
            }
            return {
              ...currentReply,
              revoked: Boolean(incoming.revoked),
              contentPreview: incoming.revoked
                ? null
                : truncateReplyPreview(incoming.content),
            };
          });
        }
        setLinksRefreshKey((k) => k + 1);
        publishChatGroupsChanged();
      } else if (payload.eventType === "MESSAGE_REACTION_CHANGED") {
        const reactionEvent =
          payload.data as ChatMessageReactionChangedEvent | null;
        if (reactionEvent?.messageId) {
          applyRealtimeReactionRef.current?.(reactionEvent);
        }
      } else if (payload.eventType === "READ_STATE_UPDATED") {
        const readerId = payload.data?.accountId;
        const rawSeq = payload.data?.lastReadSeq;
        if (typeof readerId === "string" && typeof rawSeq === "number") {
          setGroup((current) => {
            if (!current) return current;
            return {
              ...current,
              members: current.members.map((m) =>
                m.accountId === readerId
                  ? { ...m, lastReadSeq: Math.max(m.lastReadSeq, rawSeq) }
                  : m,
              ),
            };
          });
        }
      } else if (
        payload.eventType === "MEMBER_ADDED" ||
        payload.eventType === "MEMBER_REMOVED" ||
        payload.eventType === "GROUP_ADMIN_TRANSFERRED"
      ) {
        void loadGroup();
        void loadJoinRequests();
        publishChatGroupsChanged();
      } else if (payload.eventType === "GROUP_UPDATED") {
        const updateData = payload.data;
        if (updateData) {
          setGroup((current) => {
            if (!current) return current;
            return {
              ...current,
              name:
                typeof updateData.name === "string"
                  ? updateData.name
                  : current.name,
              description:
                updateData.description === null ||
                typeof updateData.description === "string"
                  ? updateData.description
                  : current.description,
              requireApproval:
                typeof updateData.requireApproval === "boolean"
                  ? updateData.requireApproval
                  : current.requireApproval,
              avatarAttachmentId:
                updateData.avatarAttachmentId === null ||
                typeof updateData.avatarAttachmentId === "string"
                  ? updateData.avatarAttachmentId
                  : current.avatarAttachmentId,
              avatarUrl:
                updateData.avatarUrl === null ||
                typeof updateData.avatarUrl === "string"
                  ? updateData.avatarUrl
                  : current.avatarUrl,
            };
          });
        } else {
          void loadGroup();
        }
        publishChatGroupsChanged();
      }
    },
    [groupId, loadGroup, loadJoinRequests],
  );

  const groupMemberAccountIds = useMemo(
    () => (group?.members ?? []).map((member) => member.accountId),
    [group?.members],
  );
  const { presenceByAccountId, applyPresenceEvent } = useChatPresence(
    groupMemberAccountIds,
    Boolean(group && !groupError && !revokedNotice),
  );

  const handleUserWsNotification = useCallback(
    (payload: ChatWsEventPayload) => {
      if (payload.eventType === "PRESENCE_UPDATED") {
        applyPresenceEvent(payload);
        return;
      }
      if (
        payload.eventType === "MESSAGE_HIDDEN_FOR_ME" &&
        payload.roomId === groupId
      ) {
        const hiddenMessageId =
          typeof payload.data?.messageId === "string"
            ? payload.data.messageId
            : null;
        if (hiddenMessageId) {
          applyHiddenMessageForMeRef.current?.(hiddenMessageId);
          setLinksRefreshKey((k) => k + 1);
          publishChatGroupsChanged();
        }
        return;
      }
      if (
        payload.eventType === "ACCESS_REVOKED" &&
        (payload.roomId === null || payload.roomId === groupId)
      ) {
        setRevokedNotice(t("chat.group.accessRevoked"));
        publishChatGroupsChanged();
        router.replace("/chat");
        return;
      }
      if (
        payload.eventType === "MEMBER_JOIN_REQUESTED" &&
        payload.roomId === groupId
      ) {
        void loadJoinRequests();
        void loadGroup();
      }
    },
    [applyPresenceEvent, groupId, loadGroup, loadJoinRequests, router, t],
  );

  const { connected: wsConnected, sendTyping } = useChatWebSocket({
    accessToken,
    projectId,
    roomId: groupId,
    enabled: Boolean(group && !groupError && !revokedNotice),
    onRoomEvent: handleRoomWsEvent,
    onUserNotification: handleUserWsNotification,
  });

  const isGroupWritable =
    group !== null &&
    group.status !== "ARCHIVED" &&
    !group.archivedAt &&
    group.status !== "PENDING_ACTIVATION" &&
    group.status !== "SUSPENDED_MIN_MEMBERS";

  const {
    typingUsers,
    handleTypingEvent,
    clearTypingUser,
    notifyTyping,
    stopTyping,
  } = useChatTyping({
    roomId: groupId,
    currentAccountId: profile?.accountId ?? null,
    enabled: Boolean(accessToken && groupId && isGroupWritable && !revokedNotice),
    sendTyping,
  });

  useEffect(() => {
    handleTypingEventRef.current = handleTypingEvent;
  }, [handleTypingEvent]);

  useEffect(() => {
    clearTypingUserRef.current = clearTypingUser;
  }, [clearTypingUser]);

  const {
    messages,
    hasMore,
    loading: messagesLoading,
    loadingOlder,
    error: messagesError,
    reload: reloadMessages,
    refresh: refreshMessages,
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
  } = useChatMessages(group && !groupError ? groupId : "", group?.lastReadSeq, {
    realtimeConnected: wsConnected,
  });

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
    refreshMessagesRef.current = refreshMessages;
  }, [refreshMessages]);

  useEffect(() => {
    pendingAttachmentsRef.current = pendingAttachments;
  }, [pendingAttachments]);

  useEffect(() => {
    return () => {
      for (const item of pendingAttachmentsRef.current) {
        revokePendingImagePreview(item);
      }
    };
  }, []);

  useEffect(() => {
    if (!accessToken || !groupId || !group || groupError) return;
    let cancelled = false;
    const loadPinned = () => {
      void chatApi
        .listPinnedMessages(groupId)
        .then((items) => {
          if (!cancelled) {
            setPinnedMessagesState({
              roomId: groupId,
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
  }, [accessToken, groupId, group, groupError]);

  useEffect(() => {
    if (!reactionPickerMessageId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setReactionPickerMessageId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [reactionPickerMessageId]);

  useEffect(() => {
    if (!shouldAutoScrollRef.current || !streamRef.current) return;
    streamRef.current.scrollTop = streamRef.current.scrollHeight;
  }, [messages.length]);

  const hasActiveSearchCriteria = Boolean(
    searchQuery.trim() || searchSenderId || searchFromDate || searchToDate,
  );

  useEffect(() => {
    if (!searchOpen || !accessToken || !groupId) return;
    const trimmed = searchQuery.trim();
    if (!trimmed && !searchSenderId && !searchFromDate && !searchToDate) {
      return;
    }

    const fromIso = searchFromDate
      ? new Date(`${searchFromDate}T00:00:00`).toISOString()
      : null;
    const toIso = searchToDate
      ? new Date(`${searchToDate}T23:59:59.999`).toISOString()
      : null;

    let cancelled = false;
    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      setSearchLoading(true);
      setSearchError(null);
      setSearchNotice(null);
      void chatApi
        .searchMessages(groupId, trimmed, 20, {
          senderAccountId: searchSenderId || null,
          from: fromIso,
          to: toIso,
        })
        .then((items) => {
          if (!cancelled) {
            setSearchResults(Array.isArray(items) ? items : []);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setSearchResults([]);
            setSearchError(
              err instanceof Error ? err.message : t("chat.group.searchError"),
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
  }, [
    searchOpen,
    searchQuery,
    searchSenderId,
    searchFromDate,
    searchToDate,
    accessToken,
    groupId,
    t,
  ]);

  useLayoutEffect(() => {
    const textarea =
      composerBoxRef.current?.querySelector<HTMLTextAreaElement>("textarea");
    if (!textarea) return;
    textarea.style.height = "auto";
    const nextHeight = Math.min(textarea.scrollHeight, 144);
    textarea.style.height = `${nextHeight}px`;
  }, [composerText]);

  useEffect(() => {
    if (!deepLinkMessageId || messagesLoading || messages.length === 0) return;
    if (handledDeepLinkMessageRef.current === deepLinkMessageId) return;
    handledDeepLinkMessageRef.current = deepLinkMessageId;
    const timerId = window.setTimeout(() => {
      void jumpToMessage(deepLinkMessageId);
    }, 60);
    return () => window.clearTimeout(timerId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deepLinkMessageId, messagesLoading, messages.length]);

  useEffect(() => {
    if (!highlightedMessageId) return;
    const timerId = window.setTimeout(() => setHighlightedMessageId(null), 2600);
    return () => window.clearTimeout(timerId);
  }, [highlightedMessageId]);

  function handleJumpToSearchResult(messageId: string) {
    const existsInView = messages.some((m) => m.messageId === messageId);
    if (!existsInView) {
      setSearchNotice(t("chat.group.searchNotInLoaded"));
      return;
    }
    setSearchNotice(null);
    setHighlightedMessageId(messageId);
    const el = streamRef.current?.querySelector(
      `[data-message-id="${messageId}"]`,
    );
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  const isArchived =
    group?.status === "ARCHIVED" || Boolean(group?.archivedAt);
  const isSuspendedOrPending =
    group?.status === "PENDING_ACTIVATION" ||
    group?.status === "SUSPENDED_MIN_MEMBERS";
  const isWritable = Boolean(group) && !isArchived && !isSuspendedOrPending;

  const trimmedComposer = composerText.trim();
  const codePointCount = countCodePoints(trimmedComposer);
  const overLimit = codePointCount > CHAT_MAX_CONTENT_CODE_POINTS;

  async function addCandidateFiles(rawFiles: File[]) {
    if (!isWritable || rawFiles.length === 0) return;

    const remainingSlots =
      CHAT_MAX_ATTACHMENTS_PER_MESSAGE - pendingAttachments.length;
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
      setPendingAttachmentsState((prev) => {
        const currentItems = prev.roomId === groupId ? prev.items : [];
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
          roomId: groupId,
          items: [...currentItems, ...itemsToAdd],
        };
      });
    }

    setComposerError(firstError);
  }

  function removePendingAttachment(localId: string) {
    setPendingAttachmentsState((prev) => {
      if (prev.roomId !== groupId) return prev;
      const target = prev.items.find((item) => item.localId === localId);
      if (target) {
        revokePendingImagePreview(target);
      }
      return {
        roomId: groupId,
        items: prev.items.filter((item) => item.localId !== localId),
      };
    });
    if (composerError) setComposerError(null);
  }

  function handleComposerPaste(
    event: React.ClipboardEvent<HTMLTextAreaElement>,
  ) {
    if (!isWritable) return;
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
      void addCandidateFiles(pastedFiles);
    }
  }

  function handleRoomDragEnter(event: React.DragEvent<HTMLDivElement>) {
    if (!isWritable || !event.dataTransfer?.types.includes("Files")) return;
    event.preventDefault();
    dragDepthRef.current += 1;
    setIsDraggingFiles(true);
  }

  function handleRoomDragOver(event: React.DragEvent<HTMLDivElement>) {
    if (!isWritable || !event.dataTransfer?.types.includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  }

  function handleRoomDragLeave(event: React.DragEvent<HTMLDivElement>) {
    if (!isWritable || !event.dataTransfer?.types.includes("Files")) return;
    event.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDraggingFiles(false);
    }
  }

  function handleRoomDrop(event: React.DragEvent<HTMLDivElement>) {
    if (!isWritable || !event.dataTransfer?.files?.length) return;
    event.preventDefault();
    dragDepthRef.current = 0;
    setIsDraggingFiles(false);
    void addCandidateFiles(Array.from(event.dataTransfer.files));
  }

  function insertMentionCandidate(candidate: GroupMentionCandidate) {
    const trigger = composerMentionTrigger;
    const replacement =
      candidate.kind === "all" ? "@all " : `@${candidate.displayName} `;
    if (candidate.kind === "member") {
      composerMentionMapRef.current.set(
        candidate.accountId,
        candidate.displayName,
      );
    }
    let nextCursor = composerText.length + replacement.length;
    if (trigger) {
      const nextText =
        composerText.slice(0, trigger.start) +
        replacement +
        composerText.slice(trigger.end);
      nextCursor = trigger.start + replacement.length;
      setComposerText(nextText);
    } else {
      const spacer =
        composerText.length > 0 && !/\s$/.test(composerText) ? " " : "";
      const nextText = composerText + spacer + replacement;
      nextCursor = nextText.length;
      setComposerText(nextText);
    }
    setComposerMentionTrigger(null);
    setComposerMentionIndex(0);
    if (composerError) setComposerError(null);
    requestAnimationFrame(() => {
      const textarea =
        composerBoxRef.current?.querySelector<HTMLTextAreaElement>("textarea");
      if (textarea) {
        textarea.focus();
        textarea.setSelectionRange(nextCursor, nextCursor);
      }
    });
  }

  function handleTriggerMentionButton() {
    if (!isWritable) return;
    const textarea =
      composerBoxRef.current?.querySelector<HTMLTextAreaElement>("textarea");
    const start = textarea?.selectionStart ?? composerText.length;
    const end = textarea?.selectionEnd ?? composerText.length;
    const needsLeadingSpace =
      start > 0 && !/\s/.test(composerText.slice(start - 1, start));
    const inserted = needsLeadingSpace ? " @" : "@";
    const nextText =
      composerText.slice(0, start) + inserted + composerText.slice(end);
    const nextCursor = start + inserted.length;
    setComposerText(nextText);
    setComposerMentionTrigger({
      start: nextCursor - 1,
      end: nextCursor,
      query: "",
    });
    setComposerMentionIndex(0);
    requestAnimationFrame(() => {
      const el =
        composerBoxRef.current?.querySelector<HTMLTextAreaElement>("textarea");
      if (el) {
        el.focus();
        el.setSelectionRange(nextCursor, nextCursor);
      }
    });
  }

  function handleInsertCodeBlock() {
    if (!isWritable) return;
    const textarea =
      composerBoxRef.current?.querySelector<HTMLTextAreaElement>("textarea");
    const start = textarea?.selectionStart ?? composerText.length;
    const end = textarea?.selectionEnd ?? composerText.length;
    const selected = composerText.slice(start, end);
    const snippet = selected ? `\`\`\`\n${selected}\n\`\`\`` : "```\n\n```";
    const nextText =
      composerText.slice(0, start) + snippet + composerText.slice(end);
    const nextCursor = selected ? start + snippet.length : start + 4;
    setComposerText(nextText);
    setComposerMentionTrigger(null);
    if (composerError) setComposerError(null);
    requestAnimationFrame(() => {
      const el =
        composerBoxRef.current?.querySelector<HTMLTextAreaElement>("textarea");
      if (el) {
        el.focus();
        el.setSelectionRange(nextCursor, nextCursor);
      }
    });
  }

  async function handleTogglePin(message: LocalChatMessage) {
    if (
      !isWritable ||
      message.revoked ||
      message.seq <= 0 ||
      pinBusyMessageId === message.messageId
    ) {
      return;
    }
    setPinBusyMessageId(message.messageId);
    setActionError(null);
    try {
      if (message.pinnedAt) {
        await unpinMessage(message.messageId);
      } else {
        await pinMessage(message.messageId);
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

  async function handleSend() {
    const attachmentsToSend = pendingAttachments;
    if (
      !isWritable ||
      (!trimmedComposer && attachmentsToSend.length === 0) ||
      overLimit
    ) {
      if (overLimit) {
        setComposerError(
          `${t("chat.group.errorMaxLength")} ${CHAT_MAX_CONTENT_CODE_POINTS} ${t("chat.group.charsUnit")}`,
        );
      }
      return;
    }
    const text = composerText;
    const currentReply = replyTarget;
    stopTyping();
    const mentions = resolveMessageMentions(
      text,
      composerMentionMapRef.current,
      group?.members ?? [],
      profile?.accountId,
    );
    setComposerText("");
    setComposerError(null);
    setEmojiOpen(false);
    setGifOpen(false);
    setComposerMentionTrigger(null);
    setComposerMentionIndex(0);
    composerMentionMapRef.current.clear();
    setReplyTarget(null);
    if (attachmentsToSend.length > 0) {
      setPendingAttachmentsState({ roomId: groupId, items: [] });
    }
    shouldAutoScrollRef.current = true;
    await sendMessage(
      text,
      undefined,
      currentReply,
      attachmentsToSend.length > 0 ? attachmentsToSend : undefined,
      mentions.mentionAll || mentions.mentionedAccountIds.length > 0
        ? mentions
        : undefined,
    );
    setLinksRefreshKey((k) => k + 1);
    publishChatGroupsChanged();
  }

  async function handleSelectGif(gifItem: ChatGifItem) {
    if (!isWritable) return;
    const currentReply = replyTarget;
    stopTyping();
    setComposerError(null);
    setEmojiOpen(false);
    setGifOpen(false);
    setReplyTarget(null);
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
    setLinksRefreshKey((k) => k + 1);
    publishChatGroupsChanged();
  }

  function startReply(message: LocalChatMessage) {
    if (message.revoked || message.seq <= 0) return;
    setActionError(null);
    const preview =
      truncateReplyPreview(message.content) ||
      (message.attachments?.length
        ? message.attachments.some((item) => item.mediaKind === "IMAGE")
          ? t("chat.attachments.sentPhotoFallback")
          : t("chat.attachments.sentFileFallback")
        : null) ||
      (message.sharedPost
        ? message.sharedPost.title || t("chat.hub.sharedPost")
        : message.gif
          ? t("chat.gif.fallbackLabel")
          : null);
    setReplyTarget({
      messageId: message.messageId,
      seq: message.seq,
      senderAccountId: message.senderAccountId,
      senderDisplayName:
        message.senderAccountId === profile?.accountId
          ? t("chat.group.you")
          : message.senderDisplayName || t("chat.group.memberFallback"),
      contentPreview: preview,
      revoked: false,
    });
    requestAnimationFrame(() => {
      composerBoxRef.current?.querySelector("textarea")?.focus();
    });
  }

  async function jumpToMessage(targetMessageId: string) {
    setJumpNotice(null);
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
      const msg = t("chat.message.replyTargetNotLoaded");
      setJumpNotice(msg);
      window.setTimeout(() => {
        setJumpNotice((prev) => (prev === msg ? null : prev));
      }, 3500);
      return;
    }

    shouldAutoScrollRef.current = false;
    targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedMessageId(targetMessageId);
  }

  async function handleToggleReaction(
    messageId: string,
    reactionType: ChatMessageReactionType,
  ) {
    setReactionPickerMessageId(null);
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
        onClose={() => setReactionPickerMessageId(null)}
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

  async function handleSaveEdit(messageId: string) {
    const trimmed = editingText.trim();
    const target = messages.find((m) => m.messageId === messageId);
    const hasAttachments = Boolean(target?.attachments?.length);
    if (
      (!trimmed && !hasAttachments) ||
      countCodePoints(trimmed) > CHAT_MAX_CONTENT_CODE_POINTS
    ) {
      return;
    }
    setEditingBusy(true);
    setActionError(null);
    try {
      const mentions = resolveMessageMentions(
        trimmed,
        new Map(),
        group?.members ?? [],
        profile?.accountId,
      );
      const updated = await editMessage(messageId, trimmed, {
        mentionedAccountIds: mentions.mentionedAccountIds,
        mentionAll: mentions.mentionAll,
      });
      setPinnedMessagesState((prev) => {
        if (prev.roomId !== groupId) return prev;
        if (!prev.items.some((item) => item.messageId === updated.messageId)) {
          return prev;
        }
        return {
          roomId: prev.roomId,
          items: prev.items.map((item) =>
            item.messageId === updated.messageId ? updated : item,
          ),
        };
      });
      setReplyTarget((currentReply) => {
        if (currentReply?.messageId !== updated.messageId) return currentReply;
        return {
          ...currentReply,
          contentPreview: truncateReplyPreview(updated.content),
        };
      });
      setEditingId(null);
      setEditingText("");
      setLinksRefreshKey((k) => k + 1);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : t("chat.group.errorEditMessage"),
      );
    } finally {
      setEditingBusy(false);
    }
  }

  async function handleConfirmRevoke() {
    if (!revokeTarget) return;
    setRevoking(true);
    setActionError(null);
    try {
      await revokeMessage(revokeTarget.messageId);
      setRevokeTarget(null);
      setLinksRefreshKey((k) => k + 1);
      toast({ title: t("chat.message.revokedToast") });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : t("chat.group.errorRevokeMessage"),
      );
    } finally {
      setRevoking(false);
    }
  }

  async function handleConfirmHideForMe() {
    if (!hideTarget) return;
    const targetId = hideTarget.messageId;
    setHiding(true);
    setActionError(null);
    try {
      await hideMessageForMe(targetId);
      if (replyTarget?.messageId === targetId) {
        setReplyTarget(null);
      }
      if (editingId === targetId) {
        setEditingId(null);
      }
      setHideTarget(null);
      setLinksRefreshKey((k) => k + 1);
      publishChatGroupsChanged();
      toast({ title: t("chat.message.hiddenForMeToast") });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : t("chat.message.hideForMeFailed"),
      );
    } finally {
      setHiding(false);
    }
  }

  async function handleCopyMessage(content: string | null | undefined) {
    if (!content?.trim()) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(content);
      } else {
        const helper = document.createElement("textarea");
        helper.value = content;
        helper.setAttribute("readonly", "");
        helper.style.position = "fixed";
        helper.style.opacity = "0";
        document.body.appendChild(helper);
        helper.select();
        const copied = document.execCommand("copy");
        document.body.removeChild(helper);
        if (!copied) return;
      }
      toast({ title: t("chat.message.copiedToast") });
    } catch {
      // Ignore clipboard failures without breaking the UI
    }
  }

  async function handleStartDirectMessage(targetAccountId: string) {
    if (
      !targetAccountId ||
      targetAccountId === profile?.accountId ||
      openingDmAccountId === targetAccountId
    ) {
      return;
    }
    setOpeningDmAccountId(targetAccountId);
    try {
      const dmRoom = await chatApi.openOrCreateDirectMessage(targetAccountId);
      publishChatDmRoomsChanged();
      router.push(`/chat/${encodeURIComponent(dmRoom.roomId)}`);
    } catch (err) {
      toast({
        tone: "danger",
        title: t("chat.group.openDmFailed"),
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setOpeningDmAccountId(null);
    }
  }

  function renderMessageActionBar(msg: LocalChatMessage, isOwn: boolean) {
    if (msg.deliveryStatus !== "sent" || msg.systemEventType) {
      return null;
    }

    const canReactAndReply = !msg.revoked && isWritable;
    const canEdit = !msg.revoked && !msg.gif && isWritable && isOwn;
    const canPin = !msg.revoked && isWritable && msg.seq > 0;
    const canRevoke = !msg.revoked && isWritable && (isOwn || isAdmin);
    const hasCopyableContent = Boolean(!msg.revoked && msg.content?.trim());
    const hasTopItems = canEdit || hasCopyableContent || canPin;
    const isToolbarPinned =
      openMenuMessageId === msg.messageId ||
      reactionPickerMessageId === msg.messageId;

    return (
      <div
        className={cn(
          "relative flex shrink-0 items-center gap-0.5 rounded-full border border-default bg-surface p-1 shadow-card transition-opacity focus-within:opacity-100 group-hover:opacity-100",
          isToolbarPinned ? "opacity-100" : "opacity-0",
        )}
      >
        {canReactAndReply ? (
          <>
            <button
              type="button"
              data-reaction-trigger-for={msg.messageId}
              aria-label={t("chat.reaction.add")}
              title={t("chat.reaction.add")}
              aria-expanded={reactionPickerMessageId === msg.messageId}
              onClick={() =>
                setReactionPickerMessageId((prev) =>
                  prev === msg.messageId ? null : msg.messageId,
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
              onClick={() => startReply(msg)}
              className="focus-ring grid size-7 place-items-center rounded-full text-secondary transition-colors hover:bg-subtle hover:text-brand"
            >
              <Reply className="size-3.5" aria-hidden="true" />
            </button>
          </>
        ) : null}

        <DropdownMenu
          open={openMenuMessageId === msg.messageId}
          onOpenChange={(open) =>
            setOpenMenuMessageId(open ? msg.messageId : null)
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
            {canEdit ? (
              <DropdownMenuItem
                onSelect={() => {
                  setEditingId(msg.messageId);
                  setEditingText(msg.content ?? "");
                }}
              >
                <Pencil className="size-3.5 text-secondary" aria-hidden="true" />
                <span>{t("chat.message.edit")}</span>
              </DropdownMenuItem>
            ) : null}
            {hasCopyableContent ? (
              <DropdownMenuItem
                onSelect={() => void handleCopyMessage(msg.content)}
              >
                <Copy className="size-3.5 text-secondary" aria-hidden="true" />
                <span>{t("chat.message.copy")}</span>
              </DropdownMenuItem>
            ) : null}
            {canPin ? (
              <DropdownMenuItem
                disabled={pinBusyMessageId === msg.messageId}
                onSelect={() => void handleTogglePin(msg)}
              >
                {msg.pinnedAt ? (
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
            {canRevoke ? (
              <DropdownMenuItem
                onSelect={() =>
                  requestAnimationFrame(() => setRevokeTarget(msg))
                }
                className="text-danger data-[highlighted]:text-danger"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                <span>{t("chat.message.revoke")}</span>
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem
              onSelect={() => requestAnimationFrame(() => setHideTarget(msg))}
            >
              <EyeOff className="size-3.5 text-secondary" aria-hidden="true" />
              <span>{t("chat.message.hideForMe")}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {canReactAndReply
          ? renderReactionPicker(msg, isOwn ? "right" : "left")
          : null}
      </div>
    );
  }

  async function handleToggleApproval(next: boolean) {
    const updated = await groupChatApi.updateGroup(projectId, groupId, {
      requireApproval: next,
    });
    setGroup(updated);
    publishChatGroupsChanged();
  }

  async function handleUpdateGroupProfile(payload: {
    name?: string;
    description?: string | null;
    avatarAttachmentId?: string | null;
    removeAvatar?: boolean;
  }) {
    const updated = await groupChatApi.updateGroup(projectId, groupId, payload);
    setGroup(updated);
    publishChatGroupsChanged();
  }

  async function handleAddMember(accountId: string) {
    await groupChatApi.addMember(projectId, groupId, accountId);
    await Promise.all([loadGroup(), loadJoinRequests()]);
    publishChatGroupsChanged();
  }

  async function handleJoinRequestDecision(
    requestId: string,
    decision: "APPROVE" | "REJECT",
  ) {
    await groupChatApi.handleJoinRequest(projectId, groupId, requestId, decision);
    await Promise.all([loadGroup(), loadJoinRequests()]);
    publishChatGroupsChanged();
  }

  async function handleRemoveMember(accountId: string) {
    await groupChatApi.removeMember(projectId, groupId, accountId);
    publishChatGroupsChanged();
    await loadGroup();
  }

  function handleOpenTransferOrLeave() {
    if (!group) return;
    const activeCount = group.members.length;
    if (activeCount <= 3) {
      setActionError(t("chat.group.minThreeLeaveHint"));
      return;
    }
    const adminCount = group.members.filter(
      (m) => m.roomRole === "ADMIN",
    ).length;
    if (isAdmin && adminCount <= 1) {
      setTransferMode("transfer-and-leave");
      setTransferOpen(true);
    } else {
      setLeaveConfirmOpen(true);
    }
  }

  function handleOpenTransferOnly() {
    if (!group || !isAdmin || transferCandidates.length === 0) return;
    setTransferMode("transfer-only");
    setTransferOpen(true);
  }

  async function handleConfirmTransferDialog(newAdminId: string) {
    await groupChatApi.transferAdmin(projectId, groupId, newAdminId);
    if (transferMode === "transfer-only") {
      await loadGroup();
      publishChatGroupsChanged();
      toast({ title: t("chat.ops.transferOnlySuccess") });
      return;
    }
    await groupChatApi.leaveGroup(projectId, groupId);
    publishChatGroupsChanged();
    router.replace("/chat");
  }

  async function handleConfirmDirectLeave() {
    setLeavingBusy(true);
    try {
      await groupChatApi.leaveGroup(projectId, groupId);
      publishChatGroupsChanged();
      setLeaveConfirmOpen(false);
      router.replace("/chat");
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : t("chat.group.errorLeaveGroup"),
      );
      setLeaveConfirmOpen(false);
    } finally {
      setLeavingBusy(false);
    }
  }

  async function handleConfirmArchiveGroup() {
    setArchivingBusy(true);
    setActionError(null);
    try {
      const updated = await groupChatApi.archiveGroup(projectId, groupId);
      setGroup(updated);
      publishChatGroupsChanged();
      setArchiveConfirmOpen(false);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : t("chat.group.errorArchiveGroup"),
      );
      setArchiveConfirmOpen(false);
    } finally {
      setArchivingBusy(false);
    }
  }

  async function handleJoinByLink() {
    if (joiningBusy) return;
    setJoiningBusy(true);
    setJoinActionError(null);
    try {
      const member = await groupChatApi.joinGroupByLink(projectId, groupId);
      if (member.status === "ACTIVE") {
        setJoinPreview(null);
        await Promise.all([loadGroup(), reloadMessages()]);
        publishChatGroupsChanged();
      } else {
        setJoinPreview((current) =>
          current ? { ...current, membershipStatus: member.status } : current,
        );
      }
    } catch (err) {
      setJoinActionError(
        err instanceof Error ? err.message : t("chat.group.joinFailedError"),
      );
    } finally {
      setJoiningBusy(false);
    }
  }

  const combinedError = groupError ?? messagesError;
  if (
    !groupLoading &&
    (joinPreviewForbidden ||
      (combinedError instanceof ChatRequestError &&
        (combinedError.status === 404 || combinedError.status === 403)))
  ) {
    if (joinPreviewForbidden) {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-4 p-6">
          <EmptyState
            icon={Lock}
            title={t("chat.group.joinPreviewForbiddenTitle")}
            description={t("chat.group.joinPreviewForbiddenDesc")}
          />
          <Link href="/chat">
            <Button>{t("chat.group.backToChatBtn")}</Button>
          </Link>
        </div>
      );
    }
    if (joinPreview && !joinPreview.defaultGroup) {
      const isPending = joinPreview.membershipStatus === "PENDING_APPROVAL";
      return (
        <div className="flex h-full items-center justify-center bg-canvas p-6">
          <div
            role="dialog"
            aria-label={joinPreview.name}
            className="w-full max-w-md rounded-card border border-default bg-surface p-6 shadow-md"
          >
            <div className="flex items-start gap-3">
              <GroupAvatar
                name={joinPreview.name}
                avatarUrl={joinPreview.avatarUrl}
                archived={joinPreview.archived}
                sizeClass="size-11"
                iconClass="size-5"
              />
              <div className="min-w-0 flex-1">
                <h1 className="truncate text-base font-bold text-primary">
                  {joinPreview.name}
                </h1>
                <p className="mt-0.5 text-xs text-secondary">
                  {t("chat.group.joinModalSubtitle")}
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Badge tone="neutral">
                {joinPreview.memberCount} {t("chat.group.membersCountUnit")}
              </Badge>
              <Badge tone={joinPreview.requireApproval ? "warning" : "success"}>
                {joinPreview.requireApproval
                  ? t("chat.group.approvalEnabled")
                  : t("chat.group.directAdd")}
              </Badge>
              {joinPreview.archived ? (
                <Badge tone="danger">{t("chat.group.archivedBadge")}</Badge>
              ) : null}
            </div>

            {joinPreview.description ? (
              <p className="mt-3 rounded-control border border-default bg-canvas px-3 py-2 text-xs text-secondary">
                {joinPreview.description}
              </p>
            ) : null}

            {joinPreview.archived ? (
              <div className="mt-4 rounded-control border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-xs text-danger-strong">
                {t("chat.group.joinModalArchivedNote")}
              </div>
            ) : isPending ? (
              <div className="mt-4 flex items-start gap-2.5 rounded-control border border-warning/40 bg-warning-soft px-3.5 py-3 text-xs text-warning-strong">
                <Clock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-semibold">
                    {t("chat.group.joinModalPendingTitle")}
                  </p>
                  <p className="mt-0.5 leading-relaxed">
                    {t("chat.group.joinModalPendingDesc")}
                  </p>
                </div>
              </div>
            ) : (
              <div className="mt-4 flex items-start gap-2.5 rounded-control border border-default bg-canvas px-3.5 py-2.5 text-xs text-secondary">
                <ShieldCheck
                  className="mt-0.5 size-4 shrink-0 text-brand"
                  aria-hidden="true"
                />
                <span>
                  {joinPreview.requireApproval
                    ? t("chat.group.joinModalApprovalNote")
                    : t("chat.group.joinModalDirectNote")}
                </span>
              </div>
            )}

            {joinActionError ? (
              <div
                role="alert"
                className="mt-3 rounded-control border border-danger bg-danger-soft px-3 py-2 text-xs text-danger-strong"
              >
                {joinActionError}
              </div>
            ) : null}

            <div className="mt-5 flex items-center justify-end gap-2 border-t border-default pt-4">
              <Link href="/chat">
                <Button type="button" variant="secondary">
                  {t("chat.group.backToMessagesLabel")}
                </Button>
              </Link>
              {!joinPreview.archived && isPending ? (
                <Button
                  type="button"
                  onClick={() => void loadGroup()}
                  className="gap-1.5"
                >
                  <RotateCcw className="size-4" aria-hidden="true" />
                  <span>{t("chat.group.checkApprovalBtn")}</span>
                </Button>
              ) : null}
              {!joinPreview.archived && !isPending ? (
                <Button
                  type="button"
                  disabled={joiningBusy}
                  onClick={() => void handleJoinByLink()}
                  className="gap-1.5"
                >
                  <UserPlus className="size-4" aria-hidden="true" />
                  <span>
                    {joiningBusy
                      ? t("chat.group.joiningBusy")
                      : t("chat.group.joinNowBtn")}
                  </span>
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-6">
        <EmptyState
          icon={Lock}
          title={
            projectId
              ? t("chat.group.projectLinkBlockedTitle")
              : t("chat.group.notFoundTitle")
          }
          description={
            projectId
              ? t("chat.group.projectLinkBlockedDesc")
              : t("chat.group.notFoundDesc")
          }
        />
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Link href="/chat">
            <Button>{t("chat.group.backToMessagesLabel")}</Button>
          </Link>
          {projectId ? (
            <Link href="/projects">
              <Button variant="secondary">
                {t("chat.group.viewProjectsBtn")}
              </Button>
            </Link>
          ) : null}
        </div>
      </div>
    );
  }

  const transferCandidates = (group?.members ?? []).filter(
    (m) => m.accountId !== profile?.accountId,
  );

  return (
    <div className="flex h-full min-h-0 w-full overflow-hidden bg-canvas">
      <div
        onDragEnter={handleRoomDragEnter}
        onDragOver={handleRoomDragOver}
        onDragLeave={handleRoomDragLeave}
        onDrop={handleRoomDrop}
        className="relative flex min-w-0 flex-1 flex-col"
      >
        {isDraggingFiles ? (
          <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-canvas/85 p-6 backdrop-blur-xs">
            <div className="flex flex-col items-center gap-2 rounded-modal border-2 border-dashed border-brand bg-surface px-8 py-6 text-center shadow-elevated">
              <Paperclip className="size-8 text-brand" aria-hidden="true" />
              <p className="text-sm font-semibold text-primary">
                {t("chat.attachments.dropFilesHint")}
              </p>
            </div>
          </div>
        ) : null}
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-default bg-surface px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            {!projectId ? (
              <Link
                href="/chat"
                aria-label={t("chat.group.backToMessagesLabel")}
                title={t("chat.group.backToMessagesLabel")}
                className="focus-ring grid size-9 shrink-0 place-items-center rounded-control text-secondary transition-colors hover:bg-subtle hover:text-primary"
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
              </Link>
            ) : null}
            <GroupAvatar
              name={group?.name || t("chat.group.loadingTitle")}
              avatarUrl={group?.avatarUrl}
              archived={isArchived}
              sizeClass="size-10"
              iconClass="size-5"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-sm font-bold text-primary">
                  {group?.name || t("chat.group.loadingTitle")}
                </h1>
                {group?.defaultGroup ? (
                  <Badge tone="neutral">{t("chat.group.defaultBadge")}</Badge>
                ) : null}
                {isArchived ? <Badge tone="danger">{t("chat.group.archivedBadge")}</Badge> : null}
                {isSuspendedOrPending ? (
                  <Badge tone="warning">{t("chat.group.waitingMinBadge")}</Badge>
                ) : null}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-secondary">
                <span>
                  {group
                    ? `${group.members.length} ${t("chat.group.membersCountUnit")}`
                    : "..."}
                </span>
                {group?.requireApproval ? (
                  <span>· {t("chat.group.approvalEnabled")}</span>
                ) : null}
                {group && !wsConnected ? (
                  <span className="inline-flex items-center gap-1">
                    ·
                    <span className="inline-block size-2 rounded-full bg-warning-strong" />
                    <span className="text-secondary">
                      {t("chat.group.connectingStatus")}
                    </span>
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              type="button"
              variant={searchOpen ? "secondary" : "icon"}
              onClick={() => {
                setSearchOpen((v) => !v);
                if (searchOpen) {
                  setSearchQuery("");
                  setSearchSenderId("");
                  setSearchFromDate("");
                  setSearchToDate("");
                  setSearchResults([]);
                  setSearchNotice(null);
                }
              }}
              title={t("chat.group.searchRoomBarTitle")}
              aria-label={t("chat.group.searchRoomLabel")}
              aria-expanded={searchOpen}
            >
              <Search className="size-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant={drawerOpen ? "secondary" : "subtle"}
              onClick={() => setDrawerOpen((v) => !v)}
              className="gap-1.5"
            >
              <Info className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">{t("chat.group.infoBtn")}</span>
            </Button>
          </div>
        </header>

        {searchOpen ? (
          <div className="shrink-0 border-b border-default bg-surface px-4 py-2.5">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-secondary"
                  aria-hidden="true"
                />
                <Input
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => {
                    const nextValue = e.target.value;
                    setSearchQuery(nextValue);
                    if (!nextValue.trim()) {
                      setSearchResults([]);
                      setSearchError(null);
                      setSearchNotice(null);
                      setSearchLoading(false);
                    }
                  }}
                  placeholder={t("chat.group.searchPlaceholder")}
                  aria-label={t("chat.group.searchRoomLabel")}
                  className="h-9 pl-9 pr-8 text-xs"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setSearchResults([]);
                      setSearchNotice(null);
                    }}
                    aria-label={t("chat.group.closeBtn")}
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
                  setSearchSenderId("");
                  setSearchFromDate("");
                  setSearchToDate("");
                  setSearchResults([]);
                  setSearchNotice(null);
                }}
              >
                {t("chat.group.closeSearchLabel")}
              </Button>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              <select
                aria-label={t("chat.ops.searchFilterSender")}
                value={searchSenderId}
                onChange={(e) => {
                  const next = e.target.value;
                  setSearchSenderId(next);
                  if (
                    !next &&
                    !searchQuery.trim() &&
                    !searchFromDate &&
                    !searchToDate
                  ) {
                    setSearchResults([]);
                    setSearchError(null);
                  }
                }}
                className="focus-ring h-8 max-w-[180px] rounded-control border border-default bg-canvas px-2 text-xs text-primary"
              >
                <option value="">{t("chat.ops.searchAllSenders")}</option>
                {(group?.members ?? []).map((member) => (
                  <option key={member.accountId} value={member.accountId}>
                    {member.displayName || member.accountId.slice(0, 8)}
                  </option>
                ))}
              </select>

              <label className="inline-flex items-center gap-1 text-[11px] text-secondary">
                <span>{t("chat.ops.searchFilterFrom")}</span>
                <input
                  type="date"
                  aria-label={t("chat.ops.searchFilterFrom")}
                  value={searchFromDate}
                  onChange={(e) => {
                    const next = e.target.value;
                    setSearchFromDate(next);
                    if (
                      !next &&
                      !searchQuery.trim() &&
                      !searchSenderId &&
                      !searchToDate
                    ) {
                      setSearchResults([]);
                      setSearchError(null);
                    }
                  }}
                  className="focus-ring h-8 rounded-control border border-default bg-canvas px-2 text-xs text-primary"
                />
              </label>

              <label className="inline-flex items-center gap-1 text-[11px] text-secondary">
                <span>{t("chat.ops.searchFilterTo")}</span>
                <input
                  type="date"
                  aria-label={t("chat.ops.searchFilterTo")}
                  value={searchToDate}
                  onChange={(e) => {
                    const next = e.target.value;
                    setSearchToDate(next);
                    if (
                      !next &&
                      !searchQuery.trim() &&
                      !searchSenderId &&
                      !searchFromDate
                    ) {
                      setSearchResults([]);
                      setSearchError(null);
                    }
                  }}
                  className="focus-ring h-8 rounded-control border border-default bg-canvas px-2 text-xs text-primary"
                />
              </label>

              {searchSenderId || searchFromDate || searchToDate ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchSenderId("");
                    setSearchFromDate("");
                    setSearchToDate("");
                    if (!searchQuery.trim()) {
                      setSearchResults([]);
                      setSearchError(null);
                      setSearchNotice(null);
                    }
                  }}
                  className="focus-ring rounded-control px-2 py-1 text-[11px] font-medium text-brand-strong hover:bg-brand-soft/60"
                >
                  {t("chat.ops.searchClearFilters")}
                </button>
              ) : null}
            </div>

            {hasActiveSearchCriteria ? (
              <div className="mt-2 max-h-48 space-y-1 overflow-y-auto rounded-card border border-default bg-canvas p-1.5">
                {searchLoading ? (
                  <p className="py-2 text-center text-xs text-secondary">
                    {t("chat.group.loadingOlder")}
                  </p>
                ) : searchError ? (
                  <p className="py-2 text-center text-xs text-danger-strong">
                    {searchError}
                  </p>
                ) : searchResults.length === 0 ? (
                  <p className="py-2 text-center text-xs text-secondary">
                    {t("chat.group.searchNoResults")}
                  </p>
                ) : (
                  searchResults.map((hit) => (
                    <button
                      key={hit.messageId}
                      type="button"
                      onClick={() => handleJumpToSearchResult(hit.messageId)}
                      className="focus-ring flex w-full flex-col gap-0.5 rounded-control px-2.5 py-2 text-left transition-colors hover:bg-surface"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-secondary">
                        <span className="font-semibold text-primary">
                          {hit.senderDisplayName || t("chat.group.memberFallback")}
                        </span>
                        <span>{formatTime(hit.createdAt, locale)}</span>
                      </div>
                      <p className="line-clamp-2 text-xs text-secondary">
                        {renderHighlightedSnippet(hit.content ?? "", searchQuery)}
                      </p>
                    </button>
                  ))
                )}
              </div>
            ) : (
              <p className="mt-1.5 text-[11px] text-secondary">
                {t("chat.group.searchEmptyHint")}
              </p>
            )}

            {searchNotice ? (
              <p className="mt-1.5 text-[11px] font-medium text-warning-strong">
                {searchNotice}
              </p>
            ) : null}
          </div>
        ) : null}

        {pinnedMessages.length > 0 ? (
          <div className="shrink-0 border-b border-default bg-surface/95 px-4 py-2">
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
                      t("chat.pin.attachmentFallback")}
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
                ) : isWritable ? (
                  <button
                    type="button"
                    disabled={pinBusyMessageId === pinnedMessages[0].messageId}
                    onClick={() =>
                      void handleTogglePin({
                        ...pinnedMessages[0],
                        deliveryStatus: "sent",
                      })
                    }
                    aria-label={t("chat.pin.unpin")}
                    title={t("chat.pin.unpin")}
                    className="focus-ring grid size-7 place-items-center rounded-control text-secondary transition-colors hover:bg-subtle hover:text-danger"
                  >
                    <PinOff className="size-3.5" aria-hidden="true" />
                  </button>
                ) : null}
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
                        {pinnedItem.senderDisplayName ||
                          t("chat.group.memberFallback")}{" "}
                        · {formatTime(pinnedItem.createdAt, locale)}
                      </p>
                      <p className="truncate text-xs text-secondary">
                        {pinnedItem.content?.trim() ||
                          t("chat.pin.attachmentFallback")}
                      </p>
                    </button>
                    {isWritable ? (
                      <button
                        type="button"
                        disabled={pinBusyMessageId === pinnedItem.messageId}
                        onClick={() =>
                          void handleTogglePin({
                            ...pinnedItem,
                            deliveryStatus: "sent",
                          })
                        }
                        aria-label={t("chat.pin.unpin")}
                        title={t("chat.pin.unpin")}
                        className="focus-ring grid size-7 shrink-0 place-items-center rounded-control text-secondary transition-colors hover:bg-subtle hover:text-danger"
                      >
                        <PinOff className="size-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {revokedNotice || isArchived || isSuspendedOrPending || actionError ? (
          <div className="border-b border-default bg-warning-soft/60 px-4 py-2 text-xs text-warning-strong">
            {revokedNotice ??
              actionError ??
              (isArchived
                ? t("chat.group.archivedBanner")
                : t("chat.group.minMembersBanner"))}
          </div>
        ) : null}

        <div
          style={roomAppearanceVars.style}
          className={cn(
            "relative flex min-h-0 flex-1 flex-col overflow-hidden",
            roomAppearanceVars.hasCustomPalette && "chat-room-has-wallpaper",
          )}
        >
          <ChatRoomWallpaperLayer
            appearance={roomAppearance}
            isDarkTheme={isDarkTheme}
          />
          <div
            ref={streamRef}
            onScroll={(e) => {
              const el = e.currentTarget;
              const nearBottom =
                el.scrollHeight - el.scrollTop - el.clientHeight < 100;
              shouldAutoScrollRef.current = nearBottom;
            }}
            className="relative z-10 min-h-0 flex-1 overflow-y-auto px-4 py-4"
          >
          {hasMore ? (
            <div className="mb-4 flex justify-center">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={loadingOlder}
                onClick={() => void loadOlder()}
              >
                {loadingOlder
                  ? t("chat.group.loadingOlder")
                  : t("chat.group.loadOlderBtn")}
              </Button>
            </div>
          ) : null}

          {messagesLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-14 w-2/3" />
              <Skeleton className="ml-auto h-14 w-1/2" />
              <Skeleton className="h-14 w-3/5" />
            </div>
          ) : messages.length === 0 ? (
            <div className="flex h-full items-center justify-center">
              <EmptyState
                icon={Users}
                title={t("chat.group.emptyTitle")}
                description={t("chat.group.emptyDesc")}
              />
            </div>
          ) : (
            <div className="space-y-3">
              {messages.map((msg, index) => {
                const prev = index > 0 ? messages[index - 1] : null;
                const showDate =
                  !prev ||
                  dateBucketKey(prev.createdAt) !==
                    dateBucketKey(msg.createdAt);
                const isOwn = msg.senderAccountId === profile?.accountId;
                const senderRole = memberRoleMap.get(msg.senderAccountId);
                const senderName =
                  msg.senderDisplayName ||
                  (isOwn
                    ? profile?.displayName || t("chat.group.you")
                    : t("chat.group.memberFallback"));
                const isEditing = editingId === msg.messageId;
                const isHighlighted = highlightedMessageId === msg.messageId;
                const readers =
                  isOwn &&
                  msg.seq > 0 &&
                  msg.deliveryStatus !== "sending" &&
                  msg.deliveryStatus !== "failed"
                    ? (group?.members ?? []).filter(
                        (m) =>
                          m.accountId !== profile?.accountId &&
                          m.status === "ACTIVE" &&
                          m.lastReadSeq >= msg.seq,
                      )
                    : [];
                const readerNames = readers.map(
                  (r) =>
                    r.displayName ||
                    r.accountId.slice(0, 8),
                );
                const seenSummary =
                  readerNames.length === 0
                    ? ""
                    : readerNames.length <= 2
                      ? `${t("chat.group.seenByPrefix")} ${readerNames.join(", ")}`
                      : `${t("chat.group.seenByPrefix")} ${readerNames.slice(0, 2).join(", ")} +${readerNames.length - 2} ${t("chat.group.andOthersUnit")}`;

                if (msg.systemEventType) {
                  const actorLabel = isOwn ? t("chat.group.you") : senderName;
                  const targetLabel =
                    msg.systemTargetAccountId === profile?.accountId
                      ? t("chat.group.you")
                      : msg.systemTargetDisplayName ||
                        t("chat.group.memberFallback");
                  const sysText = formatSystemEventText(
                    msg.systemEventType,
                    actorLabel,
                    targetLabel,
                    t,
                  );
                  return (
                    <div
                      key={msg.clientMessageId || msg.messageId}
                      data-message-id={msg.messageId}
                    >
                      {showDate ? (
                        <div className="my-4 flex justify-center">
                          <span className="chat-appearance-pill rounded-full border border-default bg-surface px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-secondary">
                            {formatDateDivider(
                              msg.createdAt,
                              locale,
                              t("chat.group.today"),
                              t("chat.group.yesterday"),
                            )}
                          </span>
                        </div>
                      ) : null}
                      <div className="my-2 flex justify-center px-2">
                        <div className="chat-appearance-pill inline-flex max-w-[90%] items-center gap-1.5 rounded-full border border-default/70 bg-subtle/80 px-3 py-1 text-center text-xs text-secondary">
                          {renderSystemEventIcon(msg.systemEventType)}
                          <span>{sysText}</span>
                          <span className="text-[11px] opacity-70">
                            · {formatTime(msg.createdAt, locale)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={msg.clientMessageId || msg.messageId}
                    data-message-id={msg.messageId}
                    className={cn(
                      "rounded-card transition-colors",
                      isHighlighted && "bg-brand-soft/40 p-1.5 ring-2 ring-brand",
                    )}
                  >
                    {showDate ? (
                      <div className="my-4 flex justify-center">
                        <span className="rounded-full border border-default bg-surface px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-secondary">
                          {formatDateDivider(
                            msg.createdAt,
                            locale,
                            t("chat.group.today"),
                            t("chat.group.yesterday"),
                          )}
                        </span>
                      </div>
                    ) : null}

                    <div
                      className={cn(
                        "group flex gap-2.5",
                        isOwn ? "justify-end" : "justify-start",
                      )}
                    >
                      {!isOwn ? (
                        <button
                          type="button"
                          disabled={openingDmAccountId === msg.senderAccountId}
                          onClick={() =>
                            void handleStartDirectMessage(msg.senderAccountId)
                          }
                          title={t("chat.group.messageMemberTitle").replace(
                            "{name}",
                            senderName,
                          )}
                          aria-label={t("chat.group.messageMemberTitle").replace(
                            "{name}",
                            senderName,
                          )}
                          className="focus-ring mt-5 shrink-0 rounded-full transition-opacity hover:opacity-85 disabled:opacity-50"
                        >
                          <Avatar
                            name={senderName}
                            avatarUrl={msg.senderAvatarUrl}
                            className="size-8"
                          />
                        </button>
                      ) : null}

                      <div
                        className={cn(
                          "flex max-w-[min(640px,82%)] flex-col",
                          isOwn ? "items-end" : "items-start",
                        )}
                      >
                        <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[11px] text-secondary">
                          {!isOwn ? (
                            <button
                              type="button"
                              disabled={
                                openingDmAccountId === msg.senderAccountId
                              }
                              onClick={() =>
                                void handleStartDirectMessage(
                                  msg.senderAccountId,
                                )
                              }
                              title={t("chat.group.messageMemberTitle").replace(
                                "{name}",
                                senderName,
                              )}
                              className="focus-ring rounded font-semibold text-primary transition-colors hover:text-brand hover:underline disabled:opacity-50"
                            >
                              {senderName}
                            </button>
                          ) : (
                            <span className="font-semibold text-primary">
                              {t("chat.group.you")}
                            </span>
                          )}
                          {senderRole ? (
                            <span
                              className={cn(
                                "rounded px-1.5 py-0.5 text-[10px] font-bold uppercase",
                                senderRole === "ADMIN"
                                  ? "bg-brand-soft text-brand-strong"
                                  : "bg-subtle text-secondary",
                              )}
                            >
                              {senderRole === "ADMIN"
                                ? t("chat.group.roleAdmin")
                                : t("chat.group.roleMember")}
                            </span>
                          ) : null}
                          <span>{formatTime(msg.createdAt, locale)}</span>
                          {msg.editedAt && !msg.revoked ? (
                            <span>{t("chat.group.editedTag")}</span>
                          ) : null}
                          {msg.pinnedAt && !msg.revoked ? (
                            <span className="inline-flex items-center gap-0.5 rounded bg-brand-soft px-1.5 py-0.5 text-[10px] font-semibold text-brand-strong">
                              <Pin className="size-2.5" aria-hidden="true" />
                              <span>{t("chat.ops.pinnedBadge")}</span>
                            </span>
                          ) : null}
                        </div>

                        {msg.revoked ? (
                          <div className="flex items-center gap-2">
                            {isOwn ? renderMessageActionBar(msg, true) : null}
                            <div className="rounded-card border border-dashed border-default bg-surface px-3.5 py-2 text-xs italic text-secondary">
                              {t("chat.group.revokedText")}
                            </div>
                            {!isOwn ? renderMessageActionBar(msg, false) : null}
                          </div>
                        ) : isEditing ? (
                          <div className="w-full min-w-[260px] rounded-card border border-brand bg-surface p-2.5 shadow-sm">
                            <Textarea
                              rows={2}
                              value={editingText}
                              onChange={(e) => setEditingText(e.target.value)}
                            />
                            <div className="mt-2 flex justify-end gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                disabled={editingBusy}
                                onClick={() => setEditingId(null)}
                              >
                                {t("chat.group.cancelShort")}
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                disabled={
                                  editingBusy ||
                                  (!editingText.trim() &&
                                    !msg.attachments?.length)
                                }
                                onClick={() => void handleSaveEdit(msg.messageId)}
                              >
                                {t("chat.group.saveBtn")}
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-2">
                              {isOwn ? renderMessageActionBar(msg, true) : null}
                              <div
                                className={cn(
                                  "flex flex-col gap-1.5",
                                  isOwn ? "items-end" : "items-start",
                                )}
                              >
                                {msg.replyTo || msg.content?.trim() ? (
                                  <div
                                    className={cn(
                                      "whitespace-pre-wrap break-words",
                                      !msg.replyTo &&
                                        isJumboEmojiMessage(msg.content)
                                        ? "select-text px-1 py-0.5 text-4xl leading-snug tracking-wide"
                                        : cn(
                                            "rounded-card px-3.5 py-2.5 text-sm leading-relaxed",
                                            isOwn
                                              ? "bg-brand text-on-brand"
                                              : "border border-default bg-surface text-primary",
                                            getBubbleAppearanceClasses(
                                              roomAppearance,
                                              isOwn ? "outgoing" : "incoming",
                                            ),
                                          ),
                                    )}
                                  >
                                    {msg.replyTo ? (
                                      <button
                                        type="button"
                                        disabled={Boolean(
                                          msg.replyTo.hiddenForMe,
                                        )}
                                        onClick={() => {
                                          if (!msg.replyTo?.hiddenForMe) {
                                            void jumpToMessage(
                                              msg.replyTo!.messageId,
                                            );
                                          }
                                        }}
                                        title={
                                          msg.replyTo.hiddenForMe
                                            ? undefined
                                            : t("chat.message.jumpToOriginal")
                                        }
                                        className={cn(
                                          "focus-ring mb-2 block w-full rounded-control border-l-2 px-2.5 py-1.5 text-left text-xs transition-colors",
                                          isOwn
                                            ? msg.replyTo.hiddenForMe
                                              ? "cursor-default border-default bg-surface/15"
                                              : "border-default bg-surface/15 hover:bg-surface/25"
                                            : msg.replyTo.hiddenForMe
                                              ? "cursor-default border-brand bg-subtle"
                                              : "border-brand bg-subtle hover:bg-brand-soft/60",
                                        )}
                                      >
                                        <span className="block truncate font-semibold">
                                          {msg.replyTo.senderAccountId ===
                                          profile?.accountId
                                            ? t("chat.group.you")
                                            : msg.replyTo.senderDisplayName ||
                                              t("chat.group.memberFallback")}
                                        </span>
                                        <span
                                          className={cn(
                                            "mt-0.5 block truncate opacity-90",
                                            (msg.replyTo.revoked ||
                                              msg.replyTo.hiddenForMe) &&
                                              "italic",
                                          )}
                                        >
                                          {msg.replyTo.hiddenForMe
                                            ? t(
                                                "chat.message.hiddenReplyPreview",
                                              )
                                            : msg.replyTo.revoked
                                              ? t("chat.group.revokedText")
                                              : msg.replyTo.contentPreview}
                                        </span>
                                      </button>
                                    ) : null}
                                    {renderMessageContentWithLinks(
                                      msg.content,
                                      isOwn,
                                      [
                                        ...(msg.mentionAll
                                          ? ["@all", "@everyone"]
                                          : []),
                                        ...(msg.mentionedAccountIds ?? [])
                                          .map((id) => memberNameById.get(id))
                                          .filter(
                                            (name): name is string =>
                                              Boolean(name),
                                          )
                                          .map((name) => `@${name}`),
                                      ],
                                    )}
                                  </div>
                                ) : null}
                                {!msg.revoked && msg.gif ? (
                                  <ChatGifMessage
                                    gif={msg.gif}
                                    deliveryStatus={msg.deliveryStatus}
                                    onOpenLightbox={() =>
                                      setLightboxState({
                                        items: [
                                          {
                                            id: msg.gif!.gifId,
                                            url: msg.gif!.url,
                                            filename:
                                              msg.gif!.title || "giphy.gif",
                                            sizeBytes: 0,
                                          },
                                        ],
                                        activeIndex: 0,
                                      })
                                    }
                                  />
                                ) : null}
                                {!msg.revoked &&
                                (msg.attachments?.length ||
                                  msg.localAttachments?.length) ? (
                                  <ChatImageAttachments
                                    roomId={groupId}
                                    attachments={msg.attachments}
                                    localAttachments={msg.localAttachments}
                                    deliveryStatus={msg.deliveryStatus}
                                    align={isOwn ? "right" : "left"}
                                    onOpenLightbox={(items, activeIndex) =>
                                      setLightboxState({ items, activeIndex })
                                    }
                                  />
                                ) : null}
                                {msg.sharedPost ? (
                                  <SharedPostCard
                                    preview={msg.sharedPost}
                                    variant="message"
                                  />
                                ) : null}
                              </div>
                              {!isOwn
                                ? renderMessageActionBar(msg, false)
                                : null}
                            </div>
                            {renderReactionBadges(
                              msg,
                              isOwn ? "right" : "left",
                            )}
                          </>
                        )}

                        {isOwn ? (
                          <div className="mt-1 flex items-center gap-1 text-[11px] text-secondary">
                            {msg.deliveryStatus === "sending" ? (
                              <>
                                <Clock className="size-3.5" aria-hidden="true" />
                                <span>{t("chat.group.sendingStatus")}</span>
                              </>
                            ) : msg.deliveryStatus === "failed" ? (
                              <button
                                type="button"
                                onClick={() => void retrySend(msg.clientMessageId)}
                                className="inline-flex items-center gap-1 font-medium text-danger hover:underline"
                              >
                                <AlertCircle
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                                <span>{t("chat.group.failedRetryStatus")}</span>
                                <RotateCcw
                                  className="size-3"
                                  aria-hidden="true"
                                />
                              </button>
                            ) : readers.length > 0 ? (
                              <button
                                type="button"
                                onClick={() => setSeenModalSeq(msg.seq)}
                                title={t("chat.group.seenByClickHint")}
                                className="focus-ring inline-flex cursor-pointer items-center gap-1 rounded font-medium text-brand-strong hover:underline"
                              >
                                <Eye className="size-3.5" aria-hidden="true" />
                                <span>{seenSummary}</span>
                              </button>
                            ) : (
                              <>
                                <Check
                                  className="size-3.5 text-brand"
                                  aria-hidden="true"
                                />
                                <span>{t("chat.group.sentStatus")}</span>
                              </>
                            )}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        </div>

        <ChatTypingIndicator
          typingUsers={typingUsers}
          fallbackName={t("chat.group.memberFallback")}
        />

        <footer className="shrink-0 border-t border-default bg-canvas px-4 py-2.5 sm:px-5">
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
            <p className="mb-1.5 text-xs text-danger-strong">{composerError}</p>
          ) : null}

          <div
            ref={composerBoxRef}
            className="relative rounded-modal border border-default bg-surface px-2.5 py-2 shadow-card focus-within:border-brand"
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={CHAT_ATTACHMENT_INPUT_ACCEPT}
              className="hidden"
              onChange={(event) => {
                const picked = Array.from(event.target.files ?? []);
                event.target.value = "";
                if (picked.length > 0) {
                  void addCandidateFiles(picked);
                }
              }}
            />
            {composerMentionTrigger && isWritable ? (
              <div
                role="listbox"
                aria-label={t("chat.ops.mentionPickerLabel")}
                className="absolute bottom-full left-0 z-30 mb-1.5 w-[min(320px,calc(100vw-2rem))] overflow-hidden rounded-card border border-default bg-surface p-1 shadow-elevated"
              >
                {mentionCandidates.length === 0 ? (
                  <p className="px-2.5 py-2 text-xs text-secondary">
                    {t("chat.ops.mentionEmpty")}
                  </p>
                ) : (
                  <div className="max-h-56 space-y-0.5 overflow-y-auto">
                    {mentionCandidates.map((candidate, idx) => {
                      const active = idx === safeMentionIndex;
                      if (candidate.kind === "all") {
                        return (
                          <button
                            key="__mention_all__"
                            type="button"
                            role="option"
                            aria-selected={active}
                            onMouseDown={(event) => {
                              event.preventDefault();
                              insertMentionCandidate(candidate);
                            }}
                            className={cn(
                              "flex w-full items-center gap-2.5 rounded-control px-2.5 py-1.5 text-left text-xs transition-colors",
                              active
                                ? "bg-brand-soft text-brand-strong"
                                : "text-primary hover:bg-subtle",
                            )}
                          >
                            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-strong">
                              <Users className="size-3.5" aria-hidden="true" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-semibold">
                                @{t("chat.ops.mentionAllLabel")}
                              </p>
                              <p className="truncate text-[11px] text-secondary">
                                {t("chat.ops.mentionAllDescription")}
                              </p>
                            </div>
                          </button>
                        );
                      }
                      return (
                        <button
                          key={candidate.accountId}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onMouseDown={(event) => {
                            event.preventDefault();
                            insertMentionCandidate(candidate);
                          }}
                          className={cn(
                            "flex w-full items-center gap-2.5 rounded-control px-2.5 py-1.5 text-left text-xs transition-colors",
                            active
                              ? "bg-brand-soft text-brand-strong"
                              : "text-primary hover:bg-subtle",
                          )}
                        >
                          <Avatar
                            name={candidate.displayName}
                            avatarUrl={candidate.avatarUrl}
                            className="size-7 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold">
                              {candidate.displayName}
                            </p>
                          </div>
                          {candidate.roomRole === "ADMIN" ? (
                            <Badge tone="brand">
                              {t("chat.group.roleAdmin")}
                            </Badge>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : null}
            <ChatEmojiPicker
              open={emojiOpen}
              triggerRef={emojiTriggerRef}
              onSelect={handleInsertEmoji}
              onClose={() => setEmojiOpen(false)}
            />
            <ChatGifPicker
              open={gifOpen}
              triggerRef={gifTriggerRef}
              onSelect={(gifItem) => void handleSelectGif(gifItem)}
              onClose={() => setGifOpen(false)}
            />
            {replyTarget ? (
              <div className="mb-2 flex items-center justify-between gap-2 rounded-control border-l-2 border-brand bg-subtle px-3 py-1.5 text-xs">
                <div className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-primary">
                    {t("chat.message.replyingTo")}{" "}
                    {replyTarget.senderDisplayName ||
                      t("chat.group.memberFallback")}
                  </span>
                  <span className="block truncate text-secondary">
                    {replyTarget.contentPreview}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyTarget(null)}
                  title={t("chat.message.cancelReply")}
                  aria-label={t("chat.message.cancelReply")}
                  className="focus-ring grid size-6 shrink-0 place-items-center rounded-control text-secondary hover:bg-surface hover:text-primary"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : null}
            {pendingAttachments.length > 0 ? (
              <div className="mb-2 flex flex-wrap gap-2 rounded-control bg-subtle p-2">
                {pendingAttachments.map((pendingItem) =>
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
                        onClick={() =>
                          removePendingAttachment(pendingItem.localId)
                        }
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
                        onClick={() =>
                          removePendingAttachment(pendingItem.localId)
                        }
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
            <textarea
              rows={1}
              value={composerText}
              disabled={!isWritable}
              placeholder={
                isWritable
                  ? `${t("chat.group.composerPlaceholderPrefix")} ${group?.name || t("chat.group.groupFallback")}...`
                  : t("chat.group.readOnlyPlaceholder")
              }
              onPaste={handleComposerPaste}
              onChange={(e) => {
                const nextValue = e.target.value;
                const cursorPos = e.target.selectionStart ?? nextValue.length;
                setComposerText(nextValue);
                const trigger = extractActiveMentionTrigger(
                  nextValue,
                  cursorPos,
                );
                setComposerMentionTrigger(trigger);
                setComposerMentionIndex(0);
                if (composerError) setComposerError(null);
                if (nextValue.trim()) {
                  notifyTyping();
                } else {
                  stopTyping();
                }
              }}
              onKeyDown={(e) => {
                if (composerMentionTrigger && mentionCandidates.length > 0) {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setComposerMentionIndex(
                      (prev) => (prev + 1) % mentionCandidates.length,
                    );
                    return;
                  }
                  if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setComposerMentionIndex(
                      (prev) =>
                        (prev - 1 + mentionCandidates.length) %
                        mentionCandidates.length,
                    );
                    return;
                  }
                  if (e.key === "Enter" || e.key === "Tab") {
                    e.preventDefault();
                    insertMentionCandidate(mentionCandidates[safeMentionIndex]);
                    return;
                  }
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setComposerMentionTrigger(null);
                    return;
                  }
                }
                if (e.key === "Escape" && replyTarget) {
                  e.preventDefault();
                  setReplyTarget(null);
                  return;
                }
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              className="block max-h-36 min-h-9 w-full resize-none bg-transparent px-1.5 py-1.5 text-sm leading-relaxed text-primary placeholder:text-secondary focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            />

            <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-default/60 pt-1.5">
              <div className="flex items-center gap-0.5">
                <button
                  ref={emojiTriggerRef}
                  type="button"
                  disabled={!isWritable}
                  onClick={() => {
                    setGifOpen(false);
                    setEmojiOpen((v) => !v);
                  }}
                  title={t("chat.group.emojiLabel")}
                  aria-label={t("chat.group.emojiLabel")}
                  aria-expanded={emojiOpen}
                  aria-haspopup="dialog"
                  className={cn(
                    "focus-ring grid size-8 place-items-center rounded-control transition-colors disabled:opacity-40",
                    emojiOpen
                      ? "bg-brand-soft text-brand-strong"
                      : "text-secondary hover:bg-subtle hover:text-primary",
                  )}
                >
                  <Smile className="size-4" aria-hidden="true" />
                </button>
                <button
                  ref={gifTriggerRef}
                  type="button"
                  disabled={!isWritable}
                  onClick={() => {
                    setEmojiOpen(false);
                    setGifOpen((v) => !v);
                  }}
                  title={t("chat.gif.openPicker")}
                  aria-label={t("chat.gif.openPicker")}
                  aria-expanded={gifOpen}
                  aria-haspopup="dialog"
                  className={cn(
                    "focus-ring inline-flex h-8 items-center justify-center rounded-control px-1.5 text-[11px] font-bold tracking-tight transition-colors disabled:opacity-40",
                    gifOpen
                      ? "bg-brand-soft text-brand-strong"
                      : "text-secondary hover:bg-subtle hover:text-primary",
                  )}
                >
                  <span className="rounded border border-current px-1 py-px leading-none">
                    GIF
                  </span>
                </button>
                <button
                  type="button"
                  disabled={
                    !isWritable ||
                    pendingAttachments.length >=
                      CHAT_MAX_ATTACHMENTS_PER_MESSAGE
                  }
                  onClick={() => fileInputRef.current?.click()}
                  title={t("chat.attachments.pickFiles")}
                  aria-label={t("chat.attachments.pickFiles")}
                  className="focus-ring grid size-8 place-items-center rounded-control text-secondary transition-colors hover:bg-subtle hover:text-primary disabled:opacity-40"
                >
                  <Paperclip className="size-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={!isWritable}
                  onClick={handleTriggerMentionButton}
                  title={t("chat.ops.mentionButton")}
                  aria-label={t("chat.ops.mentionButton")}
                  className={cn(
                    "focus-ring grid size-8 place-items-center rounded-control transition-colors disabled:opacity-40",
                    composerMentionTrigger
                      ? "bg-brand-soft text-brand-strong"
                      : "text-secondary hover:bg-subtle hover:text-primary",
                  )}
                >
                  <AtSign className="size-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={!isWritable}
                  onClick={handleInsertCodeBlock}
                  title={t("chat.ops.insertCodeBlock")}
                  aria-label={t("chat.ops.insertCodeBlock")}
                  className="focus-ring grid size-8 place-items-center rounded-control text-secondary transition-colors hover:bg-subtle hover:text-primary disabled:opacity-40"
                >
                  <Code2 className="size-4" aria-hidden="true" />
                </button>
              </div>

              <div className="flex items-center gap-2.5">
                {codePointCount > 4500 || overLimit ? (
                  <span
                    className={cn(
                      "font-mono text-[11px]",
                      overLimit ? "font-bold text-danger" : "text-secondary",
                    )}
                  >
                    {codePointCount} / {CHAT_MAX_CONTENT_CODE_POINTS}
                  </span>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  disabled={
                    !isWritable ||
                    (!trimmedComposer && pendingAttachments.length === 0) ||
                    overLimit
                  }
                  onClick={() => void handleSend()}
                  className="gap-1.5"
                >
                  <span>{t("chat.group.sendBtn")}</span>
                  <Send className="size-3.5" aria-hidden="true" />
                </Button>
              </div>
            </div>
          </div>

          <div className="mt-1.5 flex items-center justify-between text-[11px] text-secondary">
            <span>{t("chat.group.enterHint")}</span>
            <button
              type="button"
              onClick={() => void reloadMessages()}
              className="hover:text-primary"
            >
              {t("chat.group.refreshHistory")}
            </button>
          </div>
        </footer>
      </div>

      <GroupInfoDrawer
        open={drawerOpen}
        group={group}
        currentUserId={profile?.accountId ?? null}
        projectName={currentProjectName}
        joinRequests={joinRequests}
        isAdmin={isAdmin}
        linksRefreshKey={linksRefreshKey}
        messages={messages}
        onOpenLightbox={(items, activeIndex) =>
          setLightboxState({ items, activeIndex })
        }
        onClose={() => setDrawerOpen(false)}
        onToggleApproval={handleToggleApproval}
        onUpdateProfile={handleUpdateGroupProfile}
        onAddMember={handleAddMember}
        onHandleJoinRequest={handleJoinRequestDecision}
        onRemoveMember={handleRemoveMember}
        onOpenTransferOnly={handleOpenTransferOnly}
        onOpenTransferOrLeave={handleOpenTransferOrLeave}
        onOpenArchiveGroup={() => setArchiveConfirmOpen(true)}
        onMessageMember={handleStartDirectMessage}
        openingDmAccountId={openingDmAccountId}
        presenceByAccountId={presenceByAccountId}
        onOpenAppearance={() => setAppearanceDialogOpen(true)}
      />

      <ChatAppearanceDialog
        open={appearanceDialogOpen}
        roomId={groupId}
        currentAppearance={roomAppearance}
        isDarkTheme={isDarkTheme}
        disabled={!isGroupWritable}
        onOpenChange={setAppearanceDialogOpen}
        onSaved={applyRoomAppearance}
      />

      <TransferAdminDialog
        open={transferOpen}
        mode={transferMode}
        groupName={group?.name || t("chat.group.groupFallbackTitle")}
        totalMembers={group?.members.length ?? 0}
        candidates={transferCandidates}
        onOpenChange={setTransferOpen}
        onConfirmTransferAndLeave={handleConfirmTransferDialog}
      />

      <Dialog open={leaveConfirmOpen} onOpenChange={setLeaveConfirmOpen}>
        <DialogContent className="w-[min(28rem,calc(100vw-2rem))]">
          <DialogTitle>
            {t("chat.group.leaveConfirmTitlePrefix")}{" "}
            {group?.name || t("chat.group.leaveConfirmFallback")}?
          </DialogTitle>
          <DialogDescription className="mt-2 text-xs leading-relaxed text-secondary">
            {t("chat.group.leaveConfirmDesc")}
          </DialogDescription>
          <div className="mt-4 flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={leavingBusy}
              onClick={() => setLeaveConfirmOpen(false)}
            >
              {t("chat.group.cancel")}
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={leavingBusy}
              onClick={() => void handleConfirmDirectLeave()}
            >
              {leavingBusy
                ? t("chat.group.leavingBusy")
                : t("chat.group.confirmLeaveBtn")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={archiveConfirmOpen} onOpenChange={setArchiveConfirmOpen}>
        <DialogContent className="w-[min(28rem,calc(100vw-2rem))]">
          <DialogTitle className="flex items-center gap-2">
            <Archive className="size-4 text-primary" aria-hidden="true" />
            <span>
              {t("chat.group.archiveConfirmTitlePrefix")}{" "}
              {group?.name || t("chat.group.leaveConfirmFallback")}?
            </span>
          </DialogTitle>
          <DialogDescription className="mt-2 text-xs leading-relaxed text-secondary">
            {t("chat.group.archiveConfirmDesc")}
          </DialogDescription>
          <div className="mt-4 flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={archivingBusy}
              onClick={() => setArchiveConfirmOpen(false)}
            >
              {t("chat.group.cancel")}
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={archivingBusy}
              onClick={() => void handleConfirmArchiveGroup()}
            >
              {archivingBusy
                ? t("chat.group.archivingBusy")
                : t("chat.group.confirmArchiveBtn")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(revokeTarget)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setRevokeTarget(null);
        }}
      >
        <DialogContent className="w-[min(26rem,calc(100vw-2rem))]">
          <DialogTitle>{t("chat.group.revokeDialogTitle")}</DialogTitle>
          <DialogDescription className="mt-2 text-xs text-secondary">
            {t("chat.group.revokeDialogDesc")}
          </DialogDescription>
          <div className="mt-4 flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={revoking}
              onClick={() => setRevokeTarget(null)}
            >
              {t("chat.group.cancelShort")}
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={revoking}
              onClick={() => void handleConfirmRevoke()}
            >
              {revoking
                ? t("chat.group.revokingBusy")
                : t("chat.group.confirmRevokeBtn")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={hideTarget !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setHideTarget(null);
        }}
      >
        <DialogContent className="w-[min(26rem,calc(100vw-2rem))]">
          <DialogTitle>{t("chat.message.hideForMeTitle")}</DialogTitle>
          <DialogDescription className="mt-2 text-xs text-secondary">
            {t("chat.message.hideForMeDescription")}
          </DialogDescription>
          <div className="mt-4 flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={hiding}
              onClick={() => setHideTarget(null)}
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={hiding}
              onClick={() => void handleConfirmHideForMe()}
            >
              {t("chat.message.hideForMeConfirm")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={seenModalSeq !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setSeenModalSeq(null);
        }}
      >
        <DialogContent className="w-[min(26rem,calc(100vw-2rem))]">
          <DialogTitle>
            {t("chat.group.seenModalTitle")} ({seenModalReaders.length})
          </DialogTitle>
          <DialogDescription className="mt-1 text-xs text-secondary">
            {t("chat.group.seenModalDesc")}
          </DialogDescription>
          <div className="mt-3 max-h-72 space-y-1.5 overflow-y-auto pr-1">
            {seenModalReaders.map((reader) => (
              <div
                key={reader.accountId}
                className="flex items-center gap-2.5 rounded-control px-2.5 py-2 hover:bg-subtle"
              >
                <Avatar
                  name={reader.displayName || reader.accountId}
                  avatarUrl={reader.avatarUrl}
                  className="size-8 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-primary">
                    {reader.displayName || reader.accountId.slice(0, 8)}
                  </p>
                </div>
                <Badge tone={reader.roomRole === "ADMIN" ? "brand" : "neutral"}>
                  {reader.roomRole === "ADMIN"
                    ? t("chat.group.roleAdmin")
                    : t("chat.group.roleMember")}
                </Badge>
              </div>
            ))}
          </div>
          <div className="mt-4 flex justify-end">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setSeenModalSeq(null)}
            >
              {t("chat.group.seenModalClose")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      {lightboxState ? (
        <ChatImageLightbox
          items={lightboxState.items}
          activeIndex={lightboxState.activeIndex}
          onIndexChange={(nextIndex) =>
            setLightboxState((prev) =>
              prev ? { ...prev, activeIndex: nextIndex } : null,
            )
          }
          onClose={() => setLightboxState(null)}
        />
      ) : null}
    </div>
  );
}
