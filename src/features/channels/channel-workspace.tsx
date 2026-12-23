"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  BellOff,
  FileEdit,
  Hash,
  Info,
  Lock,
  Megaphone,
  Pin,
  Plus,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { useToast } from "@/src/components/providers/toast-provider";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { EmptyState } from "@/src/components/ui/empty-state";
import { Skeleton } from "@/src/components/ui/skeleton";
import { useAuth } from "@/src/features/auth/auth-provider";
import {
  ChatImageLightbox,
  type LightboxImageItem,
} from "@/src/features/chat/chat-image-attachments";
import type { ChatWsEventPayload } from "@/src/features/chat/types";
import { useChatWebSocket } from "@/src/features/chat/use-chat-websocket";
import { listMemberships } from "@/src/features/memberships/membership-service";
import { cn } from "@/src/lib/utils";
import type { ProjectRole } from "@/src/types/database";
import {
  AddChannelMemberDialog,
  ConfirmChannelActionDialog,
  CreateChannelDialog,
  PinnedPostsDialog,
  PostEditorDialog,
  SharePostDialog,
  type MultiSharePostInput,
  type SelectableAccount,
} from "./channel-dialogs";
import { ChannelInfoDrawer } from "./channel-info-drawer";
import { ChannelDraftsPanel } from "./channel-drafts-panel";
import {
  canAddChannelMember,
  canArchiveOrRestoreChannel,
  canCreateChannel,
  canDeletePost,
  canEditPost,
  canManageChannelApprovals,
  canModerateComments,
  canPinPost,
  canPublishPost,
  canReactToPost,
  canRemoveChannelMember,
  canSharePost,
  canViewDraftsTab,
} from "./channel-permissions";
import { ChannelPostCard } from "./channel-post-card";
import {
  CHAT_CHANNELS_CHANGED_EVENT,
  channelApi,
  channelErrorMessage,
  notifyChannelsChanged,
} from "./channel-service";
import type {
  ChannelScopeMode,
  ChatChannelDetail,
  ChatChannelJoinRequest,
  ChatChannelMember,
  ChatChannelPost,
  ChatChannelPostComment,
  ChatChannelSummary,
  ChatPostCategory,
  ChatPostReactionType,
  CreateChannelInput,
  JoinRequestDecision,
  SaveChannelPostInput,
} from "./types";

type PendingConfirmAction =
  | { kind: "remove_member"; member: ChatChannelMember }
  | { kind: "archive_channel"; channel: ChatChannelDetail }
  | { kind: "unarchive_channel"; channel: ChatChannelDetail }
  | { kind: "delete_post"; post: ChatChannelPost }
  | { kind: "delete_draft"; post: ChatChannelPost };

export function ChannelWorkspace({
  mode,
  projectId = null,
  channelId: propChannelId = null,
  projectName,
  projectRole = null,
  projectArchived = false,
}: {
  mode: ChannelScopeMode;
  projectId?: string | null;
  channelId?: string | null;
  projectName?: string;
  projectRole?: ProjectRole | null;
  projectArchived?: boolean;
}) {
  const router = useRouter();
  const { accessToken, profile } = useAuth();
  const { t } = useI18n();
  const { toast } = useToast();
  const callerAccountId = profile?.accountId ?? null;

  const [activeChannels, setActiveChannels] = useState<ChatChannelSummary[]>([]);
  const [archivedChannels, setArchivedChannels] = useState<ChatChannelSummary[]>([]);
  const [channelsLoading, setChannelsLoading] = useState(true);

  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(propChannelId);
  const effectiveChannelId = propChannelId ?? selectedChannelId;

  const [channelDetail, setChannelDetail] = useState<ChatChannelDetail | null>(null);
  const [posts, setPosts] = useState<ChatChannelPost[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [feedLoading, setFeedLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);

  const [showInfo, setShowInfo] = useState(true);
  const [projectAccounts, setProjectAccounts] = useState<SelectableAccount[]>([]);

  const [createOpen, setCreateOpen] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [postEditorOpen, setPostEditorOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<ChatChannelPost | null>(null);
  const [editorInitialScheduleOpen, setEditorInitialScheduleOpen] = useState(false);
  const [postSubmitBusy, setPostSubmitBusy] = useState(false);
  const [postSubmitError, setPostSubmitError] = useState<string | null>(null);

  const [activeTabState, setActiveTabState] = useState<{
    roomId: string;
    tab: "feed" | "drafts";
  } | null>(null);
  const [draftsState, setDraftsState] = useState<{
    roomId: string;
    posts: ChatChannelPost[];
  } | null>(null);
  const [draftsLoading, setDraftsLoading] = useState(false);
  const [draftsRefreshTick, setDraftsRefreshTick] = useState(0);
  const [draftActionBusyId, setDraftActionBusyId] = useState<string | null>(null);

  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [addMemberBusy, setAddMemberBusy] = useState(false);
  const [addMemberError, setAddMemberError] = useState<string | null>(null);

  const [sharePostTarget, setSharePostTarget] = useState<ChatChannelPost | null>(null);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);

  const [reactBusyPostId, setReactBusyPostId] = useState<string | null>(null);
  const [removingAccountId, setRemovingAccountId] = useState<string | null>(null);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [joinRequests, setJoinRequests] = useState<ChatChannelJoinRequest[]>([]);
  const [joinRequestsRefreshTick, setJoinRequestsRefreshTick] = useState(0);
  const [togglingApproval, setTogglingApproval] = useState(false);
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);

  const [highlightedPostId, setHighlightedPostId] = useState<string | null>(null);
  const [commentVersions, setCommentVersions] = useState<Record<string, number>>({});
  const [commentsByPost, setCommentsByPost] = useState<Record<string, ChatChannelPostComment[]>>({});
  const lastScrolledPostIdRef = useRef<string | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const lastMarkedReadSeqRef = useRef<Record<string, number>>({});

  const [pinnedState, setPinnedState] = useState<{ roomId: string; posts: ChatChannelPost[] } | null>(null);
  const [pinnedLoading, setPinnedLoading] = useState(false);
  const [pinnedDialogOpen, setPinnedDialogOpen] = useState(false);
  const [pinBusyPostId, setPinBusyPostId] = useState<string | null>(null);

  const [searchOpenRoomId, setSearchOpenRoomId] = useState<string | null>(null);
  const [searchState, setSearchState] = useState<{
    roomId: string;
    input: string;
    activeQuery: string | null;
    results: ChatChannelPost[] | null;
    loading: boolean;
    error: string | null;
  } | null>(null);

  const [lightboxState, setLightboxState] = useState<{
    items: LightboxImageItem[];
    index: number;
  } | null>(null);

  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmAction | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const applyChannelsSnapshot = useCallback(
    (
      activeItems: ChatChannelSummary[],
      archivedItems: ChatChannelSummary[],
      preferredChannelId?: string | null,
    ) => {
      const sortedActive = [...activeItems].sort((a, b) => {
        if (a.defaultChannel !== b.defaultChannel) return a.defaultChannel ? -1 : 1;
        return 0;
      });
      setActiveChannels(sortedActive);
      setArchivedChannels(archivedItems);

      setSelectedChannelId((current) => {
        const allIds = new Set([
          ...sortedActive.map((c) => c.roomId),
          ...archivedItems.map((c) => c.roomId),
        ]);
        if (preferredChannelId && allIds.has(preferredChannelId)) return preferredChannelId;
        if (current && allIds.has(current)) return current;
        return sortedActive[0]?.roomId ?? archivedItems[0]?.roomId ?? null;
      });
    },
    [],
  );

  const reloadChannels = useCallback(async (preferredChannelId?: string | null) => {
    setChannelsLoading(true);
    try {
      const [activePage, archivedPage] = await Promise.all([
        channelApi.listChannels(mode, projectId, false, 0, 50),
        channelApi.listChannels(mode, projectId, true, 0, 50),
      ]);
      applyChannelsSnapshot(activePage.items, archivedPage.items, preferredChannelId);
    } catch {
      // Keep last known channel list for share picker.
    } finally {
      setChannelsLoading(false);
    }
  }, [applyChannelsSnapshot, mode, projectId]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      channelApi.listChannels(mode, projectId, false, 0, 50),
      channelApi.listChannels(mode, projectId, true, 0, 50),
    ])
      .then(([activePage, archivedPage]) => {
        if (!active) return;
        applyChannelsSnapshot(activePage.items, archivedPage.items, propChannelId);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setChannelsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applyChannelsSnapshot, mode, projectId, propChannelId]);

  useEffect(() => {
    const onChanged = () => {
      void reloadChannels(effectiveChannelId);
    };
    window.addEventListener(CHAT_CHANNELS_CHANGED_EVENT, onChanged);
    return () => {
      window.removeEventListener(CHAT_CHANNELS_CHANGED_EVENT, onChanged);
    };
  }, [effectiveChannelId, reloadChannels]);

  useEffect(() => {
    if (mode !== "project" || !projectId) {
      return;
    }
    let mounted = true;
    void listMemberships(projectId, 0, 100, "api")
      .then((res) => {
        if (!mounted) return;
        setProjectAccounts(
          res.data.items
            .filter((m) => m.membershipStatus === "ACTIVE")
            .map((m) => ({
              accountId: m.accountId,
              displayName: m.displayName || m.email || m.accountId,
              email: m.email,
              avatarUrl: m.avatarUrl,
              roleLabel: m.roleCode,
            })),
        );
      })
      .catch(() => {
        if (mounted) setProjectAccounts([]);
      });
    return () => {
      mounted = false;
    };
  }, [mode, projectId]);

  const markRoomReadUpTo = useCallback(
    (roomId: string, seq: number) => {
      if (!roomId || seq <= 0) return;
      const prevMarked = lastMarkedReadSeqRef.current[roomId] ?? 0;
      if (seq <= prevMarked) return;
      lastMarkedReadSeqRef.current[roomId] = seq;
      void channelApi
        .markChannelRead(roomId, seq)
        .then(() => {
          setActiveChannels((prev) =>
            prev.map((ch) =>
              ch.roomId === roomId
                ? { ...ch, lastSeq: Math.max(ch.lastSeq, seq), lastReadSeq: Math.max(ch.lastReadSeq, seq), unreadCount: 0 }
                : ch,
            ),
          );
          notifyChannelsChanged();
        })
        .catch(() => {
          if (lastMarkedReadSeqRef.current[roomId] === seq) {
            lastMarkedReadSeqRef.current[roomId] = prevMarked;
          }
        });
    },
    [],
  );

  useEffect(() => {
    if (!effectiveChannelId) {
      return;
    }
    let active = true;
    void Promise.all([
      channelApi.getChannelDetail(mode, projectId, effectiveChannelId),
      channelApi.listPosts(mode, projectId, effectiveChannelId, null, 20),
      channelApi.listPinnedPosts(mode, projectId, effectiveChannelId).catch(() => [] as ChatChannelPost[]),
    ])
      .then(([detail, postsPage, pinnedItems]) => {
        if (!active) return;
        setFeedError(null);
        setChannelDetail(detail);
        setPosts(postsPage.items);
        setPinnedState({ roomId: effectiveChannelId, posts: Array.isArray(pinnedItems) ? pinnedItems : [] });
        setCommentsByPost({});
        setNextCursor(postsPage.nextCursor);
      })
      .catch((error) => {
        if (!active) return;
        setFeedError(channelErrorMessage(error, t));
        setChannelDetail(null);
        setPosts([]);
        setPinnedState(null);
        setNextCursor(null);
      })
      .finally(() => {
        if (active) setFeedLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mode, projectId, effectiveChannelId, t]);

  useEffect(() => {
    if (!effectiveChannelId || !channelDetail || channelDetail.roomId !== effectiveChannelId) {
      return;
    }
    const summary =
      activeChannels.find((c) => c.roomId === effectiveChannelId) ??
      archivedChannels.find((c) => c.roomId === effectiveChannelId);
    if (summary && (summary.unreadCount > 0 || summary.lastSeq > summary.lastReadSeq)) {
      markRoomReadUpTo(effectiveChannelId, summary.lastSeq);
    }
  }, [activeChannels, archivedChannels, channelDetail, effectiveChannelId, markRoomReadUpTo]);

  const handleRoomEvent = useCallback(
    (payload: ChatWsEventPayload) => {
      if (!effectiveChannelId || (payload.roomId && payload.roomId !== effectiveChannelId)) {
        return;
      }
      const data = payload.data ?? {};
      switch (payload.eventType as string) {
        case "POST_CREATED": {
          if (typeof data.seq === "number" && data.seq > 0) {
            markRoomReadUpTo(effectiveChannelId, data.seq);
          }
          void channelApi
            .listPosts(mode, projectId, effectiveChannelId, null, 20)
            .then((page) => {
              setPosts((prev) => {
                const freshById = new Map(page.items.map((item) => [item.postId, item]));
                const older = prev.filter((item) => !freshById.has(item.postId));
                return [...page.items, ...older];
              });
            })
            .catch(() => undefined);
          setDraftsRefreshTick((n) => n + 1);
          break;
        }
        case "POST_UPDATED": {
          if (typeof data.postId !== "string") break;
          const nextMentions = Array.isArray(data.mentionedAccountIds)
            ? data.mentionedAccountIds.filter((id): id is string => typeof id === "string")
            : undefined;
          const patchPost = (item: ChatChannelPost): ChatChannelPost =>
            item.postId === data.postId
              ? {
                  ...item,
                  title: typeof data.title === "string" ? data.title : null,
                  postCategory:
                    data.postCategory === "ANNOUNCEMENT"
                      ? ("ANNOUNCEMENT" as ChatPostCategory)
                      : ("GENERAL" as ChatPostCategory),
                  content:
                    data.content === null
                      ? null
                      : typeof data.content === "string"
                        ? data.content
                        : item.content,
                  contentHtml:
                    data.contentHtml === null
                      ? null
                      : typeof data.contentHtml === "string"
                        ? data.contentHtml
                        : item.contentHtml,
                  mentionedAccountIds: nextMentions ?? item.mentionedAccountIds,
                  mentionAll:
                    typeof data.mentionAll === "boolean" ? data.mentionAll : item.mentionAll,
                  editedAt: typeof data.editedAt === "string" ? data.editedAt : item.editedAt,
                }
              : item;
          setPosts((prev) => prev.map(patchPost));
          setPinnedState((prev) =>
            prev ? { ...prev, posts: prev.posts.map(patchPost) } : prev,
          );
          setSearchState((prev) =>
            prev && prev.results ? { ...prev, results: prev.results.map(patchPost) } : prev,
          );
          break;
        }
        case "POST_DELETED": {
          if (typeof data.postId !== "string") break;
          const markDeleted = (item: ChatChannelPost): ChatChannelPost =>
            item.postId === data.postId
              ? {
                  ...item,
                  deleted: true,
                  title: null,
                  content: null,
                  contentHtml: null,
                  sharedPost: null,
                  attachments: [],
                  mentionedAccountIds: [],
                  mentionAll: false,
                  pinnedAt: null,
                  pinnedBy: null,
                  reactionCounts: {},
                  myReaction: null,
                  deletedAt: typeof data.deletedAt === "string" ? data.deletedAt : item.deletedAt,
                }
              : item;
          setPosts((prev) => prev.map(markDeleted));
          setPinnedState((prev) =>
            prev
              ? { ...prev, posts: prev.posts.filter((item) => item.postId !== data.postId) }
              : prev,
          );
          setSearchState((prev) =>
            prev && prev.results
              ? { ...prev, results: prev.results.filter((item) => item.postId !== data.postId) }
              : prev,
          );
          break;
        }
        case "POST_PINNED": {
          if (typeof data.postId !== "string") break;
          const pinnedAt =
            typeof data.pinnedAt === "string" ? data.pinnedAt : new Date().toISOString();
          const pinnedBy = typeof data.pinnedBy === "string" ? data.pinnedBy : null;
          const applyPin = (item: ChatChannelPost): ChatChannelPost =>
            item.postId === data.postId ? { ...item, pinnedAt, pinnedBy } : item;
          setPosts((prev) => prev.map(applyPin));
          setSearchState((prev) =>
            prev && prev.results ? { ...prev, results: prev.results.map(applyPin) } : prev,
          );
          void channelApi
            .listPinnedPosts(mode, projectId, effectiveChannelId)
            .then((pinnedItems) =>
              setPinnedState({
                roomId: effectiveChannelId,
                posts: Array.isArray(pinnedItems) ? pinnedItems : [],
              }),
            )
            .catch(() => undefined);
          break;
        }
        case "POST_UNPINNED": {
          if (typeof data.postId !== "string") break;
          const clearPin = (item: ChatChannelPost): ChatChannelPost =>
            item.postId === data.postId ? { ...item, pinnedAt: null, pinnedBy: null } : item;
          setPosts((prev) => prev.map(clearPin));
          setSearchState((prev) =>
            prev && prev.results ? { ...prev, results: prev.results.map(clearPin) } : prev,
          );
          setPinnedState((prev) =>
            prev
              ? { ...prev, posts: prev.posts.filter((item) => item.postId !== data.postId) }
              : prev,
          );
          break;
        }
        case "POST_REACTION_CHANGED": {
          if (typeof data.postId !== "string") break;
          const nextCounts =
            data.reactionCounts && typeof data.reactionCounts === "object"
              ? (data.reactionCounts as Partial<Record<ChatPostReactionType, number>>)
              : undefined;
          setPosts((prev) =>
            prev.map((item) => {
              if (item.postId !== data.postId) return item;
              const isSelf = typeof data.accountId === "string" && data.accountId === callerAccountId;
              return {
                ...item,
                reactionCounts: nextCounts ?? item.reactionCounts,
                myReaction: isSelf
                  ? typeof data.reactionType === "string"
                    ? (data.reactionType as ChatPostReactionType)
                    : null
                  : item.myReaction,
              };
            }),
          );
          break;
        }
        case "POST_COMMENT_CREATED":
        case "POST_COMMENT_UPDATED":
        case "POST_COMMENT_DELETED": {
          if (typeof data.postId !== "string") break;
          const targetPostId = data.postId;
          const nextCount = typeof data.commentCount === "number" ? data.commentCount : undefined;
          if (nextCount !== undefined) {
            setPosts((prev) =>
              prev.map((item) =>
                item.postId === targetPostId ? { ...item, commentCount: nextCount } : item,
              ),
            );
          }
          const incomingComment =
            data.comment && typeof data.comment === "object"
              ? (data.comment as ChatChannelPostComment)
              : null;
          const incomingCommentId =
            typeof data.commentId === "string"
              ? data.commentId
              : incomingComment?.commentId ?? null;

          setCommentsByPost((prev) => {
            const existing = prev[targetPostId];
            if (!existing) return prev;
            if (payload.eventType === "POST_COMMENT_CREATED" && incomingComment) {
              if (existing.some((c) => c.commentId === incomingComment.commentId)) return prev;
              return { ...prev, [targetPostId]: [...existing, incomingComment] };
            }
            if (payload.eventType === "POST_COMMENT_UPDATED" && incomingComment) {
              return {
                ...prev,
                [targetPostId]: existing.map((c) =>
                  c.commentId === incomingComment.commentId
                    ? { ...incomingComment, myReaction: c.myReaction ?? incomingComment.myReaction ?? null }
                    : c,
                ),
              };
            }
            if (payload.eventType === "POST_COMMENT_DELETED" && incomingCommentId) {
              if (incomingComment) {
                return {
                  ...prev,
                  [targetPostId]: existing.map((c) =>
                    c.commentId === incomingComment.commentId ? incomingComment : c,
                  ),
                };
              }
              const remaining = existing.filter((c) => c.commentId !== incomingCommentId);
              const cleaned = remaining.filter((c) => {
                if (!c.deleted) return true;
                return remaining.some((child) => child.parentCommentId === c.commentId && !child.deleted);
              });
              return {
                ...prev,
                [targetPostId]: cleaned,
              };
            }
            return prev;
          });

          if (!incomingComment && payload.eventType !== "POST_COMMENT_DELETED") {
            setCommentVersions((prev) => ({
              ...prev,
              [targetPostId]: (prev[targetPostId] ?? 0) + 1,
            }));
          }
          break;
        }
        case "POST_COMMENT_REACTION_CHANGED": {
          if (typeof data.postId !== "string" || typeof data.commentId !== "string") break;
          const targetPostId = data.postId;
          const targetCommentId = data.commentId;
          const reactionCounts = (data.reactionCounts ?? {}) as ChatChannelPostComment["reactionCounts"];
          const actorAccountId = typeof data.actorAccountId === "string" ? data.actorAccountId : null;
          const nextReaction =
            typeof data.reactionType === "string"
              ? (data.reactionType as ChatPostReactionType)
              : null;

          setCommentsByPost((prev) => {
            const existing = prev[targetPostId];
            if (!existing) return prev;
            return {
              ...prev,
              [targetPostId]: existing.map((c) => {
                if (c.commentId !== targetCommentId) return c;
                return {
                  ...c,
                  reactionCounts,
                  myReaction:
                    actorAccountId && callerAccountId && actorAccountId === callerAccountId
                      ? nextReaction
                      : c.myReaction ?? null,
                };
              }),
            };
          });
          break;
        }
        case "MEMBER_ADDED":
        case "MEMBER_JOIN_REQUESTED":
        case "MEMBER_REMOVED":
        case "CHANNEL_ARCHIVED":
        case "CHANNEL_UNARCHIVED":
        case "CHANNEL_UPDATED": {
          void channelApi
            .getChannelDetail(mode, projectId, effectiveChannelId)
            .then((detail) => setChannelDetail(detail))
            .catch(() => undefined);
          if (
            payload.eventType === "MEMBER_ADDED" ||
            payload.eventType === "MEMBER_JOIN_REQUESTED"
          ) {
            setJoinRequestsRefreshTick((n) => n + 1);
          }
          notifyChannelsChanged();
          break;
        }
        default:
          break;
      }
    },
    [callerAccountId, effectiveChannelId, markRoomReadUpTo, mode, projectId],
  );

  const handleUserNotification = useCallback(
    (payload: ChatWsEventPayload) => {
      if (
        payload.eventType === "ACCESS_REVOKED" &&
        (!payload.roomId || payload.roomId === effectiveChannelId)
      ) {
        toast({
          title: t("chat.channel.toastAccessChangedTitle"),
          description:
            typeof payload.data?.message === "string"
              ? payload.data.message
              : t("chat.channel.toastAccessChangedDesc"),
          tone: "danger",
        });
        notifyChannelsChanged();
        return;
      }
      if (payload.eventType === "ROOM_MUTE_UPDATED") {
        const targetRoomId =
          typeof payload.data?.roomId === "string" ? payload.data.roomId : payload.roomId;
        const mutedFlag = payload.data?.muted;
        if (targetRoomId && targetRoomId === effectiveChannelId && typeof mutedFlag === "boolean") {
          setChannelDetail((prev) =>
            prev && prev.roomId === targetRoomId ? { ...prev, muted: mutedFlag } : prev,
          );
        }
        notifyChannelsChanged();
        return;
      }
      if (payload.eventType === "CHANNEL_READ_STATE_UPDATED") {
        notifyChannelsChanged();
      }
    },
    [effectiveChannelId, t, toast],
  );

  const { connected: wsConnected } = useChatWebSocket({
    accessToken,
    projectId: mode === "project" ? projectId : null,
    roomId: effectiveChannelId ?? "",
    enabled: Boolean(effectiveChannelId && accessToken),
    onRoomEvent: handleRoomEvent,
    onUserNotification: handleUserNotification,
  });

  const effectiveProjectAccounts = useMemo(
    () => (mode === "project" && projectId ? projectAccounts : []),
    [mode, projectId, projectAccounts],
  );
  const activeChannelDetail =
    effectiveChannelId && channelDetail?.roomId === effectiveChannelId ? channelDetail : null;
  const activePosts = useMemo(
    () => (effectiveChannelId && channelDetail?.roomId === effectiveChannelId ? posts : []),
    [effectiveChannelId, channelDetail, posts],
  );

  useEffect(() => {
    if (!effectiveChannelId || activePosts.length === 0) return;
    const targetPostId = new URLSearchParams(window.location.search).get("postId");
    if (!targetPostId || lastScrolledPostIdRef.current === targetPostId) return;
    if (!activePosts.some((post) => post.postId === targetPostId)) return;

    lastScrolledPostIdRef.current = targetPostId;
    let clearHighlightTimer: number | null = null;
    const frameId = window.requestAnimationFrame(() => {
      const targetEl = document.getElementById(`post-${targetPostId}`);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      setHighlightedPostId(targetPostId);
      clearHighlightTimer = window.setTimeout(() => {
        setHighlightedPostId((current) => (current === targetPostId ? null : current));
      }, 2600);
    });

    return () => {
      window.cancelAnimationFrame(frameId);
      if (clearHighlightTimer !== null) {
        window.clearTimeout(clearHighlightTimer);
      }
    };
  }, [effectiveChannelId, activePosts]);
  const effectiveNextCursor =
    effectiveChannelId && channelDetail?.roomId === effectiveChannelId ? nextCursor : null;
  const effectiveFeedLoading =
    feedLoading || Boolean(effectiveChannelId && channelDetail?.roomId !== effectiveChannelId && !feedError);

  const permissionInput = useMemo(
    () => ({
      mode,
      projectRole,
      projectArchived,
      channel: activeChannelDetail,
      callerAccountId,
    }),
    [mode, projectRole, projectArchived, activeChannelDetail, callerAccountId],
  );

  const allowCreate = canCreateChannel(mode, projectRole, projectArchived);
  const allowPublish = canPublishPost(permissionInput);
  const allowViewDraftsTab = canViewDraftsTab(permissionInput);
  const allowAddMember = canAddChannelMember(permissionInput);
  const allowArchiveOrRestore = canArchiveOrRestoreChannel(permissionInput);
  const allowManageApprovals = canManageChannelApprovals(permissionInput);
  const allowModerateComments = canModerateComments(permissionInput);
  const setPostComments = useCallback((postId: string, nextComments: ChatChannelPostComment[]) => {
    setCommentsByPost((prev) => ({ ...prev, [postId]: nextComments }));
    const activeCount = nextComments.filter((c) => !c.deleted).length;
    setPosts((prev) =>
      prev.map((item) =>
        item.postId === postId && item.commentCount !== activeCount
          ? { ...item, commentCount: activeCount }
          : item,
      ),
    );
  }, []);
  const allowRemoveMember = useCallback(
    (member: ChatChannelMember) => canRemoveChannelMember(permissionInput, member),
    [permissionInput],
  );

  useEffect(() => {
    if (!effectiveChannelId || !allowManageApprovals) {
      return;
    }
    let active = true;
    void channelApi
      .listJoinRequests(mode, projectId, effectiveChannelId)
      .then((items) => {
        if (active) setJoinRequests(Array.isArray(items) ? items : []);
      })
      .catch(() => {
        if (active) setJoinRequests([]);
      });
    return () => {
      active = false;
    };
  }, [allowManageApprovals, effectiveChannelId, joinRequestsRefreshTick, mode, projectId]);

  const effectiveJoinRequests =
    effectiveChannelId && allowManageApprovals ? joinRequests : [];

  useEffect(() => {
    if (!effectiveChannelId || !allowViewDraftsTab) {
      return;
    }
    let active = true;
    void Promise.resolve()
      .then(() => {
        if (active) setDraftsLoading(true);
        return channelApi.listDrafts(mode, projectId, effectiveChannelId);
      })
      .then((items) => {
        if (active) {
          setDraftsState({
            roomId: effectiveChannelId,
            posts: Array.isArray(items) ? items : [],
          });
        }
      })
      .catch(() => {
        if (active) {
          setDraftsState({ roomId: effectiveChannelId, posts: [] });
        }
      })
      .finally(() => {
        if (active) setDraftsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [allowViewDraftsTab, draftsRefreshTick, effectiveChannelId, mode, projectId]);

  const activeTab: "feed" | "drafts" =
    allowViewDraftsTab && effectiveChannelId && activeTabState?.roomId === effectiveChannelId
      ? activeTabState.tab
      : "feed";
  const activeDrafts = useMemo(
    () => (effectiveChannelId && draftsState?.roomId === effectiveChannelId ? draftsState.posts : []),
    [draftsState, effectiveChannelId],
  );
  const hasActionRequiredDrafts = useMemo(
    () => activeDrafts.some((p) => p.publicationStatus === "ACTION_REQUIRED"),
    [activeDrafts],
  );

  const handleCreateChannel = async (input: CreateChannelInput) => {
    setCreateBusy(true);
    setCreateError(null);
    try {
      const created = await channelApi.createChannel(mode, projectId, input);
      setCreateOpen(false);
      toast({ title: t("chat.channel.toastCreated").replace("{name}", created.name) });
      await reloadChannels(created.roomId);
      const nextHref =
        mode === "project" && projectId
          ? `/projects/${encodeURIComponent(projectId)}/channels/${encodeURIComponent(created.roomId)}`
          : `/channels/${encodeURIComponent(created.roomId)}`;
      router.push(nextHref);
    } catch (error) {
      setCreateError(channelErrorMessage(error, t));
    } finally {
      setCreateBusy(false);
    }
  };

  const activePinnedPosts = useMemo(
    () => (effectiveChannelId && pinnedState?.roomId === effectiveChannelId ? pinnedState.posts : []),
    [effectiveChannelId, pinnedState],
  );
  const searchOpen = Boolean(effectiveChannelId && searchOpenRoomId === effectiveChannelId);
  const scopedSearch =
    effectiveChannelId && searchState?.roomId === effectiveChannelId ? searchState : null;
  const searchInput = scopedSearch?.input ?? "";
  const activeSearchQuery = scopedSearch?.activeQuery ?? null;
  const searchResults = scopedSearch?.results ?? null;
  const searchLoading = Boolean(scopedSearch?.loading);
  const searchError = scopedSearch?.error ?? null;

  const focusPostInFeed = useCallback((targetPostId: string) => {
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    window.requestAnimationFrame(() => {
      const targetEl = document.getElementById(`post-${targetPostId}`);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      setHighlightedPostId(targetPostId);
      highlightTimerRef.current = window.setTimeout(() => {
        setHighlightedPostId((current) => (current === targetPostId ? null : current));
      }, 2600);
    });
  }, []);

  const handleSavePost = async (input: SaveChannelPostInput) => {
    if (!effectiveChannelId) return;
    setPostSubmitBusy(true);
    setPostSubmitError(null);
    try {
      if (editingPost) {
        const isEditingUnpublished =
          editingPost.publicationStatus !== undefined && editingPost.publicationStatus !== "PUBLISHED";
        let updated = await channelApi.updatePost(
          mode,
          projectId,
          effectiveChannelId,
          editingPost.postId,
          input,
        );
        if (
          isEditingUnpublished &&
          editingPost.publicationStatus === "SCHEDULED" &&
          input.publicationStatus === "DRAFT" &&
          !input.scheduledAt
        ) {
          updated = await channelApi.cancelSchedule(
            mode,
            projectId,
            effectiveChannelId,
            editingPost.postId,
          );
        }
        if (isEditingUnpublished) {
          setDraftsState((prev) => {
            const existing = prev && prev.roomId === effectiveChannelId ? prev.posts : [];
            return {
              roomId: effectiveChannelId,
              posts: existing.some((p) => p.postId === updated.postId)
                ? existing.map((p) => (p.postId === updated.postId ? updated : p))
                : [updated, ...existing],
            };
          });
          toast({
            title:
              updated.publicationStatus === "SCHEDULED" && updated.scheduledAt
                ? t("chat.channel.toastPostScheduled").replace(
                    "{time}",
                    new Date(updated.scheduledAt).toLocaleString(),
                  )
                : t("chat.channel.toastDraftSaved"),
          });
        } else {
          setPosts((prev) => prev.map((p) => (p.postId === updated.postId ? updated : p)));
          setPinnedState((prev) =>
            prev
              ? {
                  ...prev,
                  posts: prev.posts.map((p) => (p.postId === updated.postId ? updated : p)),
                }
              : prev,
          );
          setSearchState((prev) =>
            prev && prev.results
              ? {
                  ...prev,
                  results: prev.results.map((p) => (p.postId === updated.postId ? updated : p)),
                }
              : prev,
          );
          toast({ title: t("chat.channel.toastPostUpdated") });
        }
      } else {
        const created = await channelApi.createPost(mode, projectId, effectiveChannelId, input);
        const createdStatus = created.publicationStatus ?? "PUBLISHED";
        if (createdStatus === "PUBLISHED") {
          setPosts((prev) => {
            if (prev.some((p) => p.postId === created.postId)) return prev;
            return [created, ...prev];
          });
          setActiveTabState({ roomId: effectiveChannelId, tab: "feed" });
          toast({ title: t("chat.channel.toastPostCreated") });
        } else {
          setDraftsState((prev) => {
            const existing = prev && prev.roomId === effectiveChannelId ? prev.posts : [];
            return {
              roomId: effectiveChannelId,
              posts: [created, ...existing.filter((p) => p.postId !== created.postId)],
            };
          });
          setActiveTabState({ roomId: effectiveChannelId, tab: "drafts" });
          toast({
            title:
              createdStatus === "SCHEDULED" && created.scheduledAt
                ? t("chat.channel.toastPostScheduled").replace(
                    "{time}",
                    new Date(created.scheduledAt).toLocaleString(),
                  )
                : t("chat.channel.toastDraftSaved"),
          });
        }
      }
      setPostEditorOpen(false);
      setEditingPost(null);
      setEditorInitialScheduleOpen(false);
    } catch (error) {
      setPostSubmitError(channelErrorMessage(error, t));
      throw error;
    } finally {
      setPostSubmitBusy(false);
    }
  };

  const handleCancelSchedule = async (post: ChatChannelPost) => {
    if (!effectiveChannelId || draftActionBusyId) return;
    setDraftActionBusyId(post.postId);
    try {
      const updated = await channelApi.cancelSchedule(mode, projectId, effectiveChannelId, post.postId);
      setDraftsState((prev) =>
        prev && prev.roomId === effectiveChannelId
          ? {
              ...prev,
              posts: prev.posts.map((p) => (p.postId === updated.postId ? updated : p)),
            }
          : prev,
      );
      toast({ title: t("chat.channel.toastScheduleCanceled") });
    } catch (error) {
      toast({ title: channelErrorMessage(error, t), tone: "danger" });
    } finally {
      setDraftActionBusyId(null);
    }
  };

  const handlePublishDraftNow = async (post: ChatChannelPost) => {
    if (!effectiveChannelId || draftActionBusyId) return;
    setDraftActionBusyId(post.postId);
    try {
      const published = await channelApi.publishDraft(mode, projectId, effectiveChannelId, post.postId);
      setDraftsState((prev) =>
        prev && prev.roomId === effectiveChannelId
          ? { ...prev, posts: prev.posts.filter((p) => p.postId !== published.postId) }
          : prev,
      );
      setPosts((prev) =>
        prev.some((p) => p.postId === published.postId) ? prev : [published, ...prev],
      );
      setActiveTabState({ roomId: effectiveChannelId, tab: "feed" });
      toast({ title: t("chat.channel.toastPostCreated") });
    } catch (error) {
      toast({ title: channelErrorMessage(error, t), tone: "danger" });
    } finally {
      setDraftActionBusyId(null);
    }
  };

  const handleDeleteDraft = async (post: ChatChannelPost): Promise<boolean> => {
    if (!effectiveChannelId) return false;
    try {
      await channelApi.deletePost(mode, projectId, effectiveChannelId, post.postId);
      setDraftsState((prev) =>
        prev && prev.roomId === effectiveChannelId
          ? { ...prev, posts: prev.posts.filter((p) => p.postId !== post.postId) }
          : prev,
      );
      toast({ title: t("chat.channel.toastDraftDeleted") });
      return true;
    } catch (error) {
      const message = channelErrorMessage(error, t);
      setConfirmError(message);
      toast({ title: t("chat.channel.toastPostDeleteError"), description: message, tone: "danger" });
      return false;
    }
  };

  const handleDeletePost = async (post: ChatChannelPost): Promise<boolean> => {
    if (!effectiveChannelId) return false;
    try {
      const deleted = await channelApi.deletePost(mode, projectId, effectiveChannelId, post.postId);
      setPosts((prev) => prev.map((p) => (p.postId === deleted.postId ? deleted : p)));
      setPinnedState((prev) =>
        prev ? { ...prev, posts: prev.posts.filter((p) => p.postId !== deleted.postId) } : prev,
      );
      setSearchState((prev) =>
        prev && prev.results
          ? { ...prev, results: prev.results.filter((p) => p.postId !== deleted.postId) }
          : prev,
      );
      toast({ title: t("chat.channel.toastPostDeleted") });
      return true;
    } catch (error) {
      const message = channelErrorMessage(error, t);
      setConfirmError(message);
      toast({ title: t("chat.channel.toastPostDeleteError"), description: message, tone: "danger" });
      return false;
    }
  };

  const handleTogglePin = async (post: ChatChannelPost) => {
    if (!effectiveChannelId || pinBusyPostId) return;
    const isPinned = Boolean(post.pinnedAt);
    setPinBusyPostId(post.postId);
    try {
      const updated = isPinned
        ? await channelApi.unpinPost(mode, projectId, effectiveChannelId, post.postId)
        : await channelApi.pinPost(mode, projectId, effectiveChannelId, post.postId);
      setPosts((prev) => prev.map((p) => (p.postId === updated.postId ? updated : p)));
      setSearchState((prev) =>
        prev && prev.results
          ? {
              ...prev,
              results: prev.results.map((p) => (p.postId === updated.postId ? updated : p)),
            }
          : prev,
      );
      setPinnedState((prev) => {
        const current = prev && prev.roomId === effectiveChannelId ? prev.posts : [];
        const nextPosts = updated.pinnedAt
          ? [updated, ...current.filter((p) => p.postId !== updated.postId)]
          : current.filter((p) => p.postId !== updated.postId);
        return { roomId: effectiveChannelId, posts: nextPosts };
      });
      toast({
        title: updated.pinnedAt
          ? t("chat.channel.toastPostPinned")
          : t("chat.channel.toastPostUnpinned"),
      });
    } catch (error) {
      toast({
        title: channelErrorMessage(error, t),
        tone: "danger",
      });
    } finally {
      setPinBusyPostId(null);
    }
  };

  const handleOpenPinnedDialog = () => {
    setPinnedDialogOpen(true);
    if (!effectiveChannelId) return;
    setPinnedLoading(true);
    void channelApi
      .listPinnedPosts(mode, projectId, effectiveChannelId)
      .then((pinnedItems) =>
        setPinnedState({
          roomId: effectiveChannelId,
          posts: Array.isArray(pinnedItems) ? pinnedItems : [],
        }),
      )
      .catch(() => undefined)
      .finally(() => setPinnedLoading(false));
  };

  const handleJumpToPinnedPost = (post: ChatChannelPost) => {
    setPinnedDialogOpen(false);
    setSearchOpenRoomId(null);
    setSearchState(null);
    setPosts((prev) => {
      if (prev.some((item) => item.postId === post.postId)) return prev;
      return [post, ...prev];
    });
    focusPostInFeed(post.postId);
  };

  const handleRunSearch = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!effectiveChannelId) return;
    const trimmed = searchInput.trim();
    if (!trimmed) {
      setSearchState((prev) =>
        prev && prev.roomId === effectiveChannelId
          ? { ...prev, activeQuery: null, results: null, error: null }
          : prev,
      );
      return;
    }
    setSearchState({
      roomId: effectiveChannelId,
      input: searchInput,
      activeQuery: trimmed,
      results: searchResults,
      loading: true,
      error: null,
    });
    try {
      const results = await channelApi.searchPosts(mode, projectId, effectiveChannelId, trimmed, 20);
      setSearchState({
        roomId: effectiveChannelId,
        input: trimmed,
        activeQuery: trimmed,
        results: Array.isArray(results) ? results : [],
        loading: false,
        error: null,
      });
    } catch (error) {
      setSearchState({
        roomId: effectiveChannelId,
        input: trimmed,
        activeQuery: trimmed,
        results: [],
        loading: false,
        error: channelErrorMessage(error, t),
      });
    }
  };

  const clearSearch = () => {
    setSearchState(null);
    setSearchOpenRoomId(null);
  };

  const handleReact = async (post: ChatChannelPost, reactionType: ChatPostReactionType) => {
    if (!effectiveChannelId) return;
    setReactBusyPostId(post.postId);
    try {
      const res = await channelApi.upsertReaction(
        mode,
        projectId,
        effectiveChannelId,
        post.postId,
        reactionType,
      );
      setPosts((prev) =>
        prev.map((item) =>
          item.postId === post.postId
            ? { ...item, reactionCounts: res.reactionCounts, myReaction: res.myReaction }
            : item,
        ),
      );
    } catch (error) {
      toast({ title: t("chat.channel.toastReactError"), description: channelErrorMessage(error, t), tone: "danger" });
    } finally {
      setReactBusyPostId(null);
    }
  };

  const handleRemoveReaction = async (post: ChatChannelPost) => {
    if (!effectiveChannelId) return;
    setReactBusyPostId(post.postId);
    try {
      await channelApi.removeReaction(mode, projectId, effectiveChannelId, post.postId);
      setPosts((prev) =>
        prev.map((item) => {
          if (item.postId !== post.postId) return item;
          const nextCounts = { ...item.reactionCounts };
          if (item.myReaction && (nextCounts[item.myReaction] ?? 0) > 0) {
            const updatedCount = (nextCounts[item.myReaction] ?? 1) - 1;
            if (updatedCount <= 0) delete nextCounts[item.myReaction];
            else nextCounts[item.myReaction] = updatedCount;
          }
          return { ...item, reactionCounts: nextCounts, myReaction: null };
        }),
      );
    } catch (error) {
      toast({ title: t("chat.channel.toastUnreactError"), description: channelErrorMessage(error, t), tone: "danger" });
    } finally {
      setReactBusyPostId(null);
    }
  };

  const handleSharePost = async (input: MultiSharePostInput) => {
    if (!effectiveChannelId || !sharePostTarget || input.targetRoomIds.length === 0) return;
    setShareBusy(true);
    setShareError(null);
    try {
      const results = await Promise.allSettled(
        input.targetRoomIds.map((targetRoomId) =>
          channelApi.sharePost(
            mode,
            projectId,
            effectiveChannelId,
            sharePostTarget.postId,
            { targetRoomId, comment: input.comment },
          ),
        ),
      );
      let successCount = 0;
      const errors: string[] = [];
      for (const result of results) {
        if (result.status === "fulfilled") {
          successCount += 1;
        } else {
          errors.push(channelErrorMessage(result.reason, t));
        }
      }
      if (errors.length === 0) {
        setSharePostTarget(null);
        toast({
          title:
            successCount > 1
              ? t("chat.channel.toastShareMany").replace("{count}", String(successCount))
              : t("chat.channel.toastShareOne"),
        });
      } else {
        setShareError(errors[0]);
        if (successCount > 0) {
          toast({
            title: t("chat.channel.toastSharePartial")
              .replace("{success}", String(successCount))
              .replace("{fail}", String(errors.length)),
            tone: "danger",
          });
        }
      }
    } finally {
      setShareBusy(false);
    }
  };

  const handleAddMember = async (accountIds: string[]) => {
    if (!effectiveChannelId || accountIds.length === 0) return;
    setAddMemberBusy(true);
    setAddMemberError(null);
    try {
      const results = await Promise.allSettled(
        accountIds.map((accountId) =>
          channelApi.addMember(mode, projectId, effectiveChannelId, accountId),
        ),
      );
      const addedMembers: ChatChannelMember[] = [];
      const errors: string[] = [];

      for (const result of results) {
        if (result.status === "fulfilled") {
          addedMembers.push(result.value);
        } else {
          errors.push(channelErrorMessage(result.reason, t));
        }
      }

      const activeAdded = addedMembers.filter((m) => m.status !== "PENDING_APPROVAL");
      const pendingAdded = addedMembers.filter((m) => m.status === "PENDING_APPROVAL");

      if (activeAdded.length > 0) {
        setChannelDetail((prev) => {
          if (!prev) return prev;
          const existingIds = new Set(prev.members.map((m) => m.accountId));
          const uniqueAdded = activeAdded.filter((m) => !existingIds.has(m.accountId));
          return uniqueAdded.length > 0 ? { ...prev, members: [...prev.members, ...uniqueAdded] } : prev;
        });
      }
      if (pendingAdded.length > 0 && allowManageApprovals) {
        setJoinRequestsRefreshTick((n) => n + 1);
      }

      if (errors.length === 0) {
        setAddMemberOpen(false);
        if (pendingAdded.length > 0 && activeAdded.length === 0) {
          toast({
            title:
              pendingAdded.length > 1
                ? t("chat.channel.toastAddMembersPendingMany").replace("{count}", String(pendingAdded.length))
                : t("chat.channel.toastAddMemberPendingOne"),
          });
        } else {
          toast({
            title:
              addedMembers.length > 1
                ? t("chat.channel.toastAddMembersMany").replace("{count}", String(addedMembers.length))
                : t("chat.channel.toastAddMemberOne"),
          });
        }
      } else {
        setAddMemberError(errors[0]);
        if (addedMembers.length > 0) {
          toast({
            title: t("chat.channel.toastAddMembersPartial")
              .replace("{success}", String(addedMembers.length))
              .replace("{fail}", String(errors.length)),
            tone: "danger",
          });
        }
      }
    } finally {
      setAddMemberBusy(false);
    }
  };

  const handleToggleRequireApproval = async () => {
    if (!effectiveChannelId || !activeChannelDetail || togglingApproval) return;
    const nextValue = !activeChannelDetail.requireApproval;
    setTogglingApproval(true);
    try {
      const updated = await channelApi.updateSettings(mode, projectId, effectiveChannelId, nextValue);
      setChannelDetail(updated);
      toast({
        title: updated.requireApproval
          ? t("chat.channel.toastApprovalOn")
          : t("chat.channel.toastApprovalOff"),
      });
    } catch (error) {
      toast({
        title: t("chat.channel.toastApprovalError"),
        description: channelErrorMessage(error, t),
        tone: "danger",
      });
    } finally {
      setTogglingApproval(false);
    }
  };

  const handleJoinRequestAction = async (requestId: string, decision: JoinRequestDecision) => {
    if (!effectiveChannelId || busyRequestId) return;
    setBusyRequestId(requestId);
    try {
      await channelApi.handleJoinRequest(mode, projectId, effectiveChannelId, requestId, decision);
      setJoinRequests((prev) => prev.filter((item) => item.requestId !== requestId));
      const fresh = await channelApi.getChannelDetail(mode, projectId, effectiveChannelId);
      setChannelDetail(fresh);
      toast({
        title:
          decision === "APPROVE"
            ? t("chat.channel.toastJoinApproved")
            : t("chat.channel.toastJoinRejected"),
      });
    } catch (error) {
      toast({
        title: t("chat.channel.toastJoinRequestError"),
        description: channelErrorMessage(error, t),
        tone: "danger",
      });
    } finally {
      setBusyRequestId(null);
    }
  };

  const handleRemoveMember = async (member: ChatChannelMember): Promise<boolean> => {
    if (!effectiveChannelId) return false;
    setRemovingAccountId(member.accountId);
    try {
      await channelApi.removeMember(mode, projectId, effectiveChannelId, member.accountId);
      setChannelDetail((prev) =>
        prev
          ? {
              ...prev,
              members: prev.members.filter((m) => m.accountId !== member.accountId),
            }
          : prev,
      );
      toast({ title: t("chat.channel.toastRemoveMember") });
      return true;
    } catch (error) {
      const message = channelErrorMessage(error, t);
      setConfirmError(message);
      toast({ title: t("chat.channel.toastRemoveMemberError"), description: message, tone: "danger" });
      return false;
    } finally {
      setRemovingAccountId(null);
    }
  };

  const handleToggleArchive = async (): Promise<boolean> => {
    if (!effectiveChannelId || !activeChannelDetail) return false;
    const isCurrentlyArchived = activeChannelDetail.archivedAt !== null;
    setArchiveBusy(true);
    try {
      const updated = isCurrentlyArchived
        ? await channelApi.unarchiveChannel(mode, projectId, effectiveChannelId)
        : await channelApi.archiveChannel(mode, projectId, effectiveChannelId);
      setChannelDetail(updated);
      toast({
        title: isCurrentlyArchived
          ? t("chat.channel.toastRestored")
          : t("chat.channel.toastArchived"),
      });
      await reloadChannels(updated.roomId);
      return true;
    } catch (error) {
      const message = channelErrorMessage(error, t);
      setConfirmError(message);
      toast({
        title: t("chat.channel.toastArchiveError"),
        description: message,
        tone: "danger",
      });
      return false;
    } finally {
      setArchiveBusy(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!pendingConfirm) return;
    setConfirmBusy(true);
    setConfirmError(null);
    let succeeded = false;
    try {
      if (pendingConfirm.kind === "remove_member") {
        succeeded = await handleRemoveMember(pendingConfirm.member);
      } else if (
        pendingConfirm.kind === "archive_channel" ||
        pendingConfirm.kind === "unarchive_channel"
      ) {
        succeeded = await handleToggleArchive();
      } else if (pendingConfirm.kind === "delete_post") {
        succeeded = await handleDeletePost(pendingConfirm.post);
      } else if (pendingConfirm.kind === "delete_draft") {
        succeeded = await handleDeleteDraft(pendingConfirm.post);
      }
      if (succeeded) {
        setPendingConfirm(null);
      }
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleLoadMore = async () => {
    if (!effectiveChannelId || !effectiveNextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await channelApi.listPosts(mode, projectId, effectiveChannelId, effectiveNextCursor, 20);
      setPosts((prev) => {
        const existingIds = new Set(prev.map((p) => p.postId));
        return [...prev, ...page.items.filter((p) => !existingIds.has(p.postId))];
      });
      setNextCursor(page.nextCursor);
    } catch (error) {
      toast({ title: t("chat.channel.toastLoadMoreError"), description: channelErrorMessage(error, t), tone: "danger" });
    } finally {
      setLoadingMore(false);
    }
  };

  const selectedArchived = activeChannelDetail?.archivedAt !== null;
  const allChannelsForShare = useMemo(
    () => [...activeChannels, ...archivedChannels],
    [activeChannels, archivedChannels],
  );

  const confirmModalConfig = useMemo(() => {
    if (!pendingConfirm) return null;
    if (pendingConfirm.kind === "remove_member") {
      const targetName = pendingConfirm.member.displayName || t("chat.channel.thisMemberFallback");
      const channelName = activeChannelDetail?.name ?? "channel";
      return {
        title: t("chat.channel.confirmRemoveTitle"),
        description: t("chat.channel.confirmRemoveDesc")
          .replace("{name}", targetName)
          .replace("{channel}", channelName),
        confirmLabel: t("chat.channel.confirmRemoveBtn"),
        tone: "danger" as const,
      };
    }
    if (pendingConfirm.kind === "archive_channel") {
      return {
        title: t("chat.channel.confirmArchiveTitle").replace("{name}", pendingConfirm.channel.name),
        description: t("chat.channel.confirmArchiveDesc"),
        confirmLabel: t("chat.channel.confirmArchiveBtn"),
        tone: "warning" as const,
      };
    }
    if (pendingConfirm.kind === "unarchive_channel") {
      return {
        title: t("chat.channel.confirmRestoreTitle").replace("{name}", pendingConfirm.channel.name),
        description: t("chat.channel.confirmRestoreDesc"),
        confirmLabel: t("chat.channel.confirmRestoreBtn"),
        tone: "primary" as const,
      };
    }
    if (pendingConfirm.kind === "delete_draft") {
      return {
        title: t("chat.channel.confirmDeleteDraftTitle"),
        description: t("chat.channel.confirmDeleteDraftDesc"),
        confirmLabel: t("chat.channel.confirmDeletePostBtn"),
        tone: "danger" as const,
      };
    }
    return {
      title: t("chat.channel.confirmDeletePostTitle"),
      description: t("chat.channel.confirmDeletePostDesc"),
      confirmLabel: t("chat.channel.confirmDeletePostBtn"),
      tone: "danger" as const,
    };
  }, [activeChannelDetail?.name, pendingConfirm, t]);

  const renderPostCard = (post: ChatChannelPost) => (
    <ChannelPostCard
      key={post.postId}
      mode={mode}
      projectId={projectId}
      post={post}
      canEdit={canEditPost(permissionInput, post)}
      canDelete={canDeletePost(permissionInput, post)}
      canPin={canPinPost(permissionInput, post)}
      canReact={canReactToPost(permissionInput, post)}
      canShare={canSharePost(permissionInput, post)}
      canComment={allowPublish && !post.deleted}
      canModerateComments={allowModerateComments && !post.deleted}
      reactBusy={reactBusyPostId === post.postId}
      pinBusy={pinBusyPostId === post.postId}
      highlighted={highlightedPostId === post.postId}
      currentUserAccountId={callerAccountId}
      currentUserName={profile?.displayName ?? null}
      currentUserAvatarUrl={profile?.avatarUrl ?? null}
      channelMembers={activeChannelDetail?.members ?? []}
      comments={commentsByPost[post.postId]}
      commentVersion={commentVersions[post.postId] ?? 0}
      onEdit={(target) => {
        setEditingPost(target);
        setEditorInitialScheduleOpen(false);
        setPostSubmitError(null);
        setPostEditorOpen(true);
      }}
      onDelete={(target) => {
        setConfirmError(null);
        setPendingConfirm({ kind: "delete_post", post: target });
      }}
      onTogglePin={(target) => void handleTogglePin(target)}
      onOpenLightbox={(items, index) => setLightboxState({ items, index })}
      onReact={(target, type) => void handleReact(target, type)}
      onRemoveReaction={(target) => void handleRemoveReaction(target)}
      onShare={(target) => {
        setShareError(null);
        setSharePostTarget(target);
      }}
      onCommentsChange={setPostComments}
    />
  );

  return (
    <section className="flex h-full min-h-0 w-full flex-col bg-surface">
      {/* Center Feed + Optional Right Info Drawer */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-surface">
          {/* Channel Header */}
          <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-default px-4 py-3 sm:px-5">
            {activeChannelDetail ? (
              <>
                <div className="flex min-w-0 items-center gap-3">
                  {mode === "global" ? (
                    <Link
                      href="/chat"
                      aria-label={t("chat.channel.backToMessages")}
                      title={t("chat.channel.backToMessages")}
                      className="focus-ring grid size-9 shrink-0 place-items-center rounded-control text-secondary transition-colors hover:bg-subtle hover:text-primary"
                    >
                      <ArrowLeft className="size-4" aria-hidden="true" />
                    </Link>
                  ) : null}
                  <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="flex items-center gap-1.5 truncate text-base font-bold text-primary">
                      <Hash className="size-4 shrink-0 text-brand" aria-hidden="true" />
                      <span className="truncate">{activeChannelDetail.name}</span>
                    </h1>
                    <Badge tone="neutral">
                      {mode === "project" ? projectName || t("chat.channel.projectType") : t("chat.channel.globalType")}
                    </Badge>
                    {activeChannelDetail.defaultChannel ? <Badge tone="brand">{t("chat.channel.defaultBadge")}</Badge> : null}
                    {activeChannelDetail.muted ? (
                      <button
                        type="button"
                        onClick={() => setShowInfo(true)}
                        aria-label={t("chat.channel.mutedBadgeAria")}
                        title={t("chat.channel.mutedHeaderTitle")}
                        className="focus-ring inline-flex size-6 items-center justify-center rounded-full bg-subtle text-secondary transition-colors hover:text-primary"
                      >
                        <BellOff className="size-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                    {selectedArchived ? (
                      <Badge tone="warning">
                        <Lock className="size-3" aria-hidden="true" />
                        {t("chat.channel.archivedReadOnlyBadge")}
                      </Badge>
                    ) : null}
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-subtle px-2 py-0.5 text-[11px] font-medium text-secondary">
                      <span
                        className={cn("size-1.5 rounded-full", wsConnected ? "bg-success" : "bg-warning")}
                        aria-hidden="true"
                      />
                      {wsConnected ? t("chat.channel.statusLive") : t("chat.channel.statusSyncing")}
                    </span>
                  </div>
                  {activeChannelDetail.description ? (
                    <p className="mt-0.5 truncate text-xs text-secondary">{activeChannelDetail.description}</p>
                  ) : null}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant={searchOpen || activeSearchQuery !== null ? "secondary" : "subtle"}
                    size="sm"
                    onClick={() => {
                      if (!effectiveChannelId) return;
                      if (searchOpen) {
                        clearSearch();
                      } else {
                        setSearchOpenRoomId(effectiveChannelId);
                      }
                    }}
                    aria-label={t("chat.channel.searchBtnAria")}
                    aria-expanded={searchOpen}
                    title={t("chat.channel.searchBtnAria")}
                  >
                    <Search className="size-4" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="subtle"
                    size="sm"
                    onClick={handleOpenPinnedDialog}
                    aria-label={t("chat.channel.pinnedBtnLabel")}
                    title={t("chat.channel.pinnedBtnLabel")}
                  >
                    <Pin className="size-4" aria-hidden="true" />
                    <span>
                      {t("chat.channel.pinnedBtnLabel")}
                      {activePinnedPosts.length > 0 ? ` (${activePinnedPosts.length})` : ""}
                    </span>
                  </Button>
                  {allowPublish ? (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setEditingPost(null);
                        setEditorInitialScheduleOpen(false);
                        setPostSubmitError(null);
                        setPostEditorOpen(true);
                      }}
                    >
                      <Plus className="size-4" aria-hidden="true" />
                      <span>{t("chat.channel.newPostBtn")}</span>
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant={showInfo ? "secondary" : "subtle"}
                    size="sm"
                    onClick={() => setShowInfo((v) => !v)}
                    aria-expanded={showInfo}
                  >
                    <Info className="size-4" aria-hidden="true" />
                    <span>{t("chat.channel.infoBtn")}</span>
                  </Button>
                </div>
              </>
            ) : (
              <div className="flex w-full items-center justify-between">
                <p className="text-sm font-semibold text-secondary">
                  {channelsLoading ? t("chat.channel.loadingTitle") : t("chat.channel.selectPrompt")}
                </p>
                {allowCreate ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setCreateError(null);
                      setCreateOpen(true);
                    }}
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    <span>{t("chat.channel.createBtn")}</span>
                  </Button>
                ) : null}
              </div>
            )}
          </header>

          {activeChannelDetail && allowViewDraftsTab ? (
            <div
              role="tablist"
              aria-label={activeChannelDetail.name}
              className="flex shrink-0 items-center gap-1 border-b border-default bg-surface px-4 py-1.5 sm:px-5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "feed"}
                onClick={() =>
                  effectiveChannelId && setActiveTabState({ roomId: effectiveChannelId, tab: "feed" })
                }
                className={cn(
                  "focus-ring inline-flex items-center gap-1.5 rounded-control px-3 py-1.5 text-xs font-semibold transition-colors",
                  activeTab === "feed"
                    ? "bg-brand-soft text-brand-strong"
                    : "text-secondary hover:bg-subtle hover:text-primary",
                )}
              >
                <Megaphone className="size-3.5" aria-hidden="true" />
                <span>{t("chat.channel.tabFeed")}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "drafts"}
                onClick={() => {
                  if (!effectiveChannelId) return;
                  setActiveTabState({ roomId: effectiveChannelId, tab: "drafts" });
                  setDraftsRefreshTick((n) => n + 1);
                }}
                className={cn(
                  "focus-ring inline-flex items-center gap-1.5 rounded-control px-3 py-1.5 text-xs font-semibold transition-colors",
                  activeTab === "drafts"
                    ? "bg-brand-soft text-brand-strong"
                    : "text-secondary hover:bg-subtle hover:text-primary",
                )}
              >
                <FileEdit className="size-3.5" aria-hidden="true" />
                <span>{t("chat.channel.tabDrafts")}</span>
                {activeDrafts.length > 0 ? (
                  <span className="rounded-full bg-subtle px-1.5 py-0.5 font-mono text-[11px] text-primary">
                    {activeDrafts.length}
                  </span>
                ) : null}
                {hasActionRequiredDrafts ? (
                  <span className="size-2 rounded-full bg-warning" aria-hidden="true" />
                ) : null}
              </button>
            </div>
          ) : null}

          {activeChannelDetail && searchOpen ? (
            <form
              onSubmit={(e) => void handleRunSearch(e)}
              className="flex shrink-0 items-center gap-2 border-b border-default bg-canvas px-4 py-2 sm:px-5"
            >
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-secondary"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    if (!effectiveChannelId) return;
                    setSearchState({
                      roomId: effectiveChannelId,
                      input: nextVal,
                      activeQuery: activeSearchQuery,
                      results: searchResults,
                      loading: searchLoading,
                      error: searchError,
                    });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      e.preventDefault();
                      clearSearch();
                    }
                  }}
                  placeholder={t("chat.channel.searchPlaceholder")}
                  aria-label={t("chat.channel.searchBtnAria")}
                  autoFocus
                  className="focus-ring h-9 w-full rounded-control border border-default bg-surface pl-9 pr-8 text-sm text-primary placeholder:text-secondary"
                />
                {searchInput ? (
                  <button
                    type="button"
                    onClick={clearSearch}
                    aria-label={t("chat.channel.searchClearBtn")}
                    title={t("chat.channel.searchClearBtn")}
                    className="focus-ring absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded text-secondary hover:bg-subtle hover:text-primary"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
              <Button type="submit" size="sm" loading={searchLoading} disabled={!searchInput.trim()}>
                {t("chat.channel.searchSubmitBtn")}
              </Button>
            </form>
          ) : null}

          {/* Archived / Read-only Banners matching Channel (Lưu trữ).png */}
          {activeChannelDetail && projectArchived ? (
            <div className="shrink-0 border-b border-warning/30 bg-warning-soft px-4 py-2.5 text-xs font-medium text-warning-strong sm:px-5">
              {t("chat.channel.projectArchivedBanner")}
            </div>
          ) : activeChannelDetail && selectedArchived ? (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-warning/30 bg-warning-soft px-4 py-2.5 text-xs text-warning-strong sm:px-5">
              <span className="flex items-center gap-2 font-medium">
                <Lock className="size-4 shrink-0" aria-hidden="true" />
                <span>
                  {t("chat.channel.channelArchivedBanner")}
                </span>
              </span>
              {allowArchiveOrRestore ? (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  loading={archiveBusy}
                  onClick={() => {
                    setConfirmError(null);
                    setPendingConfirm({
                      kind: "unarchive_channel",
                      channel: activeChannelDetail,
                    });
                  }}
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  <span>{t("chat.channel.restoreBannerBtn")}</span>
                </Button>
              ) : null}
            </div>
          ) : null}

          {/* Posts Feed */}
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-canvas p-4 sm:p-5">
            {effectiveFeedLoading || (!effectiveChannelId && channelsLoading) ? (
              <div className="space-y-4">
                <Skeleton className="h-36 w-full" />
                <Skeleton className="h-36 w-full" />
              </div>
            ) : feedError ? (
              <div role="alert" className="rounded-card border border-danger bg-danger-soft p-4 text-sm text-danger-strong">
                <p className="font-semibold">{t("chat.channel.loadErrorTitle")}</p>
                <p className="mt-1">{feedError}</p>
              </div>
            ) : !activeChannelDetail ? (
              <EmptyState
                icon={Megaphone}
                title={t("chat.channel.emptyChannelTitle")}
                description={
                  mode === "global"
                    ? t("chat.channel.emptyGlobalDesc")
                    : t("chat.channel.emptyProjectDesc")
                }
              />
            ) : activeTab === "drafts" ? (
              <ChannelDraftsPanel
                posts={activeDrafts}
                loading={draftsLoading}
                permissionInput={permissionInput}
                busyPostId={draftActionBusyId}
                onEdit={(target) => {
                  setEditingPost(target);
                  setEditorInitialScheduleOpen(false);
                  setPostSubmitError(null);
                  setPostEditorOpen(true);
                }}
                onReschedule={(target) => {
                  setEditingPost(target);
                  setEditorInitialScheduleOpen(true);
                  setPostSubmitError(null);
                  setPostEditorOpen(true);
                }}
                onCancelSchedule={(target) => void handleCancelSchedule(target)}
                onPublishNow={(target) => void handlePublishDraftNow(target)}
                onDelete={(target) => {
                  setConfirmError(null);
                  setPendingConfirm({ kind: "delete_draft", post: target });
                }}
              />
            ) : activePosts.length === 0 ? (
              <EmptyState
                icon={Megaphone}
                title={t("chat.channel.emptyPostsTitle")}
                description={
                  allowPublish
                    ? t("chat.channel.emptyPostsWritableDesc")
                    : t("chat.channel.emptyPostsReadonlyDesc")
                }
              />
            ) : activeSearchQuery !== null ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-default bg-surface px-4 py-2.5 text-xs">
                  <span className="font-semibold text-primary">
                    {searchLoading
                      ? t("chat.channel.searchingLabel")
                      : t("chat.channel.searchSummary")
                          .replace("{count}", String((searchResults ?? []).length))
                          .replace("{query}", activeSearchQuery)}
                  </span>
                  <Button type="button" size="sm" variant="subtle" onClick={clearSearch}>
                    {t("chat.channel.searchClearBtn")}
                  </Button>
                </div>
                {searchLoading ? (
                  <div className="space-y-4">
                    <Skeleton className="h-32 w-full" />
                    <Skeleton className="h-32 w-full" />
                  </div>
                ) : searchError ? (
                  <div role="alert" className="rounded-card border border-danger bg-danger-soft p-4 text-sm text-danger-strong">
                    {searchError}
                  </div>
                ) : !searchResults || searchResults.length === 0 ? (
                  <EmptyState
                    icon={Search}
                    title={t("chat.channel.searchEmptyTitle")}
                    description={t("chat.channel.searchEmptyDesc")}
                  />
                ) : (
                  searchResults.map(renderPostCard)
                )}
              </>
            ) : (
              <>
                {activePosts.map(renderPostCard)}

                {effectiveNextCursor ? (
                  <div className="flex justify-center pt-2">
                    <Button
                      type="button"
                      variant="secondary"
                      loading={loadingMore}
                      onClick={() => void handleLoadMore()}
                    >
                      {t("chat.channel.loadMorePostsBtn")}
                    </Button>
                  </div>
                ) : null}
              </>
            )}
          </div>
        </div>

        {showInfo && activeChannelDetail ? (
          <ChannelInfoDrawer
            mode={mode}
            channel={activeChannelDetail}
            canAddMember={allowAddMember}
            canArchiveOrRestore={allowArchiveOrRestore}
            canManageApprovals={allowManageApprovals}
            canRemoveMember={allowRemoveMember}
            archiveBusy={archiveBusy}
            togglingApproval={togglingApproval}
            removingAccountId={removingAccountId}
            joinRequests={effectiveJoinRequests}
            busyRequestId={busyRequestId}
            onClose={() => setShowInfo(false)}
            onOpenAddMember={() => {
              setAddMemberError(null);
              setAddMemberOpen(true);
            }}
            onRemoveMember={(member) => {
              setConfirmError(null);
              setPendingConfirm({ kind: "remove_member", member });
            }}
            onToggleArchive={() => {
              setConfirmError(null);
              setPendingConfirm({
                kind: selectedArchived ? "unarchive_channel" : "archive_channel",
                channel: activeChannelDetail,
              });
            }}
            onToggleRequireApproval={() => void handleToggleRequireApproval()}
            onHandleJoinRequest={(requestId, decision) =>
              void handleJoinRequestAction(requestId, decision)
            }
            onMutedChange={(muted) => {
              setChannelDetail((prev) =>
                prev && prev.roomId === effectiveChannelId ? { ...prev, muted } : prev,
              );
              setActiveChannels((prev) =>
                prev.map((c) => (c.roomId === effectiveChannelId ? { ...c, muted } : c)),
              );
            }}
          />
        ) : null}
      </div>

      <CreateChannelDialog
        open={createOpen}
        mode={mode}
        availableAccounts={effectiveProjectAccounts}
        callerAccountId={callerAccountId}
        submitting={createBusy}
        error={createError}
        onOpenChange={setCreateOpen}
        onSubmit={handleCreateChannel}
      />

      <PostEditorDialog
        open={postEditorOpen}
        roomId={effectiveChannelId}
        members={activeChannelDetail?.members ?? []}
        currentUserAccountId={callerAccountId}
        editingPost={editingPost}
        initialScheduleOpen={editorInitialScheduleOpen}
        submitting={postSubmitBusy}
        error={postSubmitError}
        onOpenChange={(open) => {
          setPostEditorOpen(open);
          if (!open) {
            setEditingPost(null);
            setEditorInitialScheduleOpen(false);
          }
        }}
        onSubmit={handleSavePost}
      />

      <PinnedPostsDialog
        open={pinnedDialogOpen}
        posts={activePinnedPosts}
        loading={pinnedLoading}
        pinBusyPostId={pinBusyPostId}
        canUnpin={(post) => canPinPost(permissionInput, post)}
        onOpenChange={setPinnedDialogOpen}
        onUnpin={handleTogglePin}
        onJumpToPost={handleJumpToPinnedPost}
      />

      {lightboxState ? (
        <ChatImageLightbox
          items={lightboxState.items}
          activeIndex={lightboxState.index}
          onIndexChange={(nextIndex) =>
            setLightboxState((prev) => (prev ? { ...prev, index: nextIndex } : prev))
          }
          onClose={() => setLightboxState(null)}
        />
      ) : null}

      <AddChannelMemberDialog
        open={addMemberOpen}
        mode={mode}
        channel={activeChannelDetail}
        availableAccounts={effectiveProjectAccounts}
        submitting={addMemberBusy}
        error={addMemberError}
        onOpenChange={setAddMemberOpen}
        onSubmit={handleAddMember}
      />

      <SharePostDialog
        open={sharePostTarget !== null}
        sourceChannelId={effectiveChannelId}
        projectId={projectId}
        post={sharePostTarget}
        availableChannels={allChannelsForShare}
        submitting={shareBusy}
        error={shareError}
        onOpenChange={(open) => {
          if (!open) setSharePostTarget(null);
        }}
        onSubmit={handleSharePost}
      />

      <ConfirmChannelActionDialog
        open={confirmModalConfig !== null}
        title={confirmModalConfig?.title ?? ""}
        description={confirmModalConfig?.description ?? ""}
        confirmLabel={confirmModalConfig?.confirmLabel ?? t("chat.channel.confirmFallbackBtn")}
        tone={confirmModalConfig?.tone ?? "danger"}
        submitting={confirmBusy}
        error={confirmError}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmError(null);
            setPendingConfirm(null);
          }
        }}
        onConfirm={handleConfirmAction}
      />
    </section>
  );
}
