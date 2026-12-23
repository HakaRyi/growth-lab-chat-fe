"use client";

import {
  ChevronDown,
  ChevronUp,
  CornerDownRight,
  ImageOff,
  ImagePlus,
  Loader2,
  MoreHorizontal,
  Pencil,
  RotateCcw,
  Send,
  SmilePlus,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { useToast } from "@/src/components/providers/toast-provider";
import { Avatar } from "@/src/components/ui/avatar";
import { Button } from "@/src/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/src/components/ui/dropdown-menu";
import {
  deletePendingAttachment,
  getAttachmentDownloadUrl,
  invalidateAttachmentUrlCache,
} from "@/src/features/chat/chat-attachment-service";
import { ChatCodeText } from "@/src/features/chat/chat-code-text";
import type { LightboxImageItem } from "@/src/features/chat/chat-image-attachments";
import {
  classifyChatAttachmentFile,
  uploadChatAttachment,
} from "@/src/features/chat/chat-media-upload";
import type { ChatAttachmentSummary } from "@/src/features/chat/types";
import type { TranslationKey } from "@/src/lib/i18n/messages";
import { cn } from "@/src/lib/utils";
import { countUnicodeCodePoints } from "./channel-permissions";
import { channelApi, channelErrorMessage } from "./channel-service";
import type {
  ChannelScopeMode,
  ChatChannelPostComment,
  ChatPostReactionType,
} from "./types";

const COMMENT_IMAGE_ACCEPT =
  "image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif";
const DEFAULT_VISIBLE_ROOTS = 3;
const EXPANDED_COLLAPSED_REPLIES_LIMIT = 2;

const COMMENT_REACTIONS: ReadonlyArray<{
  type: ChatPostReactionType;
  labelKey: TranslationKey;
  emoji: string;
  activeTextClass: string;
}> = [
  { type: "LIKE", labelKey: "chat.channel.reactionLike", emoji: "👍", activeTextClass: "text-brand-strong" },
  { type: "HEART", labelKey: "chat.channel.reactionHeart", emoji: "❤️", activeTextClass: "text-danger" },
  { type: "LAUGH", labelKey: "chat.channel.reactionLaugh", emoji: "😂", activeTextClass: "text-warning-strong" },
  { type: "WOW", labelKey: "chat.channel.reactionWow", emoji: "😮", activeTextClass: "text-warning-strong" },
  { type: "SAD", labelKey: "chat.channel.reactionSad", emoji: "😢", activeTextClass: "text-warning-strong" },
  { type: "ANGRY", labelKey: "chat.channel.reactionAngry", emoji: "😡", activeTextClass: "text-danger" },
];

function formatCommentTime(iso: string | null | undefined, locale: string): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "vi-VN", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function CommentImageAttachment({
  roomId,
  attachment,
  onOpenLightbox,
}: {
  roomId: string;
  attachment: ChatAttachmentSummary;
  onOpenLightbox?: (items: LightboxImageItem[], initialIndex: number) => void;
}) {
  const { t } = useI18n();
  const [retryCount, setRetryCount] = useState(0);
  const requestKey = `${roomId}:${attachment.attachmentId}:${retryCount}`;
  const [resolved, setResolved] = useState<{
    key: string;
    url: string | null;
    failed: boolean;
  }>({ key: "", url: null, failed: false });
  const retriedOnImgErrorRef = useRef(false);

  useEffect(() => {
    let active = true;
    retriedOnImgErrorRef.current = false;

    void getAttachmentDownloadUrl(roomId, attachment.attachmentId)
      .then((resolvedUrl) => {
        if (!active) return;
        setResolved({ key: requestKey, url: resolvedUrl, failed: false });
      })
      .catch(() => {
        if (!active) return;
        setResolved({ key: requestKey, url: null, failed: true });
      });

    return () => {
      active = false;
    };
  }, [roomId, attachment.attachmentId, requestKey]);

  const loading = resolved.key !== requestKey;
  const url = loading ? null : resolved.url;
  const failed = loading ? false : resolved.failed;

  if (loading) {
    return (
      <div className="mt-1.5 flex h-[120px] w-[200px] items-center justify-center rounded-xl border border-default bg-surface-muted">
        <Loader2 className="size-4 animate-spin text-secondary" aria-hidden="true" />
      </div>
    );
  }

  if (failed || !url) {
    return (
      <button
        type="button"
        onClick={() => {
          invalidateAttachmentUrlCache(roomId, attachment.attachmentId);
          setRetryCount((prev) => prev + 1);
        }}
        className="focus-ring mt-1.5 inline-flex h-[100px] w-[200px] flex-col items-center justify-center gap-1 rounded-xl border border-default bg-surface-muted px-3 text-xs text-secondary hover:text-primary"
      >
        <div className="flex items-center gap-1.5">
          <ImageOff className="size-4" aria-hidden="true" />
          <RotateCcw className="size-3.5" aria-hidden="true" />
        </div>
        <span className="max-w-full truncate">{attachment.originalFilename}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() =>
        onOpenLightbox?.(
          [
            {
              id: attachment.attachmentId,
              url,
              filename: attachment.originalFilename,
              sizeBytes: attachment.sizeBytes,
            },
          ],
          0,
        )
      }
      aria-label={attachment.originalFilename || t("chat.channel.commentAttachImageAria")}
      className="focus-ring mt-1.5 block max-w-[260px] overflow-hidden rounded-xl border border-default bg-surface-muted transition-opacity hover:opacity-95"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt={attachment.originalFilename}
        loading="lazy"
        onError={() => {
          if (retriedOnImgErrorRef.current) {
            setResolved({ key: requestKey, url: null, failed: true });
            return;
          }
          retriedOnImgErrorRef.current = true;
          invalidateAttachmentUrlCache(roomId, attachment.attachmentId);
          setRetryCount((prev) => prev + 1);
        }}
        className="h-auto max-h-[220px] w-auto max-w-[260px] object-cover"
      />
    </button>
  );
}

interface PendingCommentImage {
  file: File;
  previewUrl: string;
}

interface ReplyTarget {
  commentId: string;
  authorDisplayName: string;
}

export function ChannelPostComments({
  mode,
  projectId,
  channelId,
  postId,
  comments,
  commentsLoading,
  canComment,
  canReact,
  canModerateComments,
  showAllComments,
  onShowAllComments,
  focusInputSignal = 0,
  currentUserAccountId,
  currentUserName,
  currentUserAvatarUrl,
  onCommentsChange,
  onOpenLightbox,
}: {
  mode: ChannelScopeMode;
  projectId: string | null;
  channelId: string;
  postId: string;
  comments: ChatChannelPostComment[];
  commentsLoading: boolean;
  canComment: boolean;
  canReact: boolean;
  canModerateComments: boolean;
  showAllComments: boolean;
  onShowAllComments: () => void;
  focusInputSignal?: number;
  currentUserAccountId?: string | null;
  currentUserName?: string | null;
  currentUserAvatarUrl?: string | null;
  onCommentsChange?: (postId: string, next: ChatChannelPostComment[]) => void;
  onOpenLightbox?: (items: LightboxImageItem[], initialIndex: number) => void;
}) {
  const { locale, t } = useI18n();
  const { toast } = useToast();

  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [replyTarget, setReplyTarget] = useState<ReplyTarget | null>(null);
  const [pendingImage, setPendingImage] = useState<PendingCommentImage | null>(null);
  const [expandedRoots, setExpandedRoots] = useState<Record<string, boolean>>({});
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState("");
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [reactBusyId, setReactBusyId] = useState<string | null>(null);
  const [trayOpenCommentId, setTrayOpenCommentId] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingPreviewUrlRef = useRef<string | null>(null);
  const trayCloseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    pendingPreviewUrlRef.current = pendingImage?.previewUrl ?? null;
  }, [pendingImage]);

  useEffect(() => {
    return () => {
      if (pendingPreviewUrlRef.current) {
        URL.revokeObjectURL(pendingPreviewUrlRef.current);
      }
      if (trayCloseTimerRef.current !== null) {
        window.clearTimeout(trayCloseTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (focusInputSignal > 0) {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [focusInputSignal]);

  useEffect(() => {
    if (!trayOpenCommentId) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setTrayOpenCommentId(null);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [trayOpenCommentId]);

  const openReactionTray = (commentId: string) => {
    if (!canReact || reactBusyId === commentId) return;
    if (trayCloseTimerRef.current !== null) {
      window.clearTimeout(trayCloseTimerRef.current);
      trayCloseTimerRef.current = null;
    }
    setTrayOpenCommentId(commentId);
  };

  const scheduleCloseReactionTray = () => {
    if (trayCloseTimerRef.current !== null) {
      window.clearTimeout(trayCloseTimerRef.current);
    }
    trayCloseTimerRef.current = window.setTimeout(() => {
      setTrayOpenCommentId(null);
    }, 180);
  };

  const clearPendingImage = useCallback(() => {
    setPendingImage((prev) => {
      if (prev) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, []);

  const attachImageFile = useCallback(
    (file: File) => {
      try {
        const kind = classifyChatAttachmentFile(file);
        if (kind !== "IMAGE") {
          toast({ title: t("chat.channel.commentImageOnlyLimit"), tone: "danger" });
          return;
        }
      } catch {
        toast({ title: t("chat.channel.commentImageOnlyLimit"), tone: "danger" });
        return;
      }

      const previewUrl = URL.createObjectURL(file);
      setPendingImage((prev) => {
        if (prev) URL.revokeObjectURL(prev.previewUrl);
        return { file, previewUrl };
      });
    },
    [t, toast],
  );

  const { roots, repliesByRoot } = useMemo(() => {
    const rootIds = new Set(comments.filter((c) => !c.parentCommentId).map((c) => c.commentId));
    const rootItems: ChatChannelPostComment[] = [];
    const childMap = new Map<string, ChatChannelPostComment[]>();

    for (const item of comments) {
      if (item.parentCommentId && rootIds.has(item.parentCommentId)) {
        const list = childMap.get(item.parentCommentId) ?? [];
        list.push(item);
        childMap.set(item.parentCommentId, list);
      } else {
        rootItems.push(item);
      }
    }

    return { roots: rootItems, repliesByRoot: childMap };
  }, [comments]);

  const hiddenRootsCount =
    !showAllComments && roots.length > DEFAULT_VISIBLE_ROOTS
      ? roots.length - DEFAULT_VISIBLE_ROOTS
      : 0;
  const visibleRoots =
    hiddenRootsCount > 0 ? roots.slice(-DEFAULT_VISIBLE_ROOTS) : roots;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canComment || busy) return;
    const trimmed = draft.trim();
    if (!trimmed && !pendingImage) return;
    if (countUnicodeCodePoints(trimmed) > 2000) {
      toast({ title: t("chat.channel.commentMaxLenError"), tone: "danger" });
      return;
    }

    setBusy(true);
    let uploadedAttachmentId: string | null = null;
    try {
      if (pendingImage) {
        setUploadingImage(true);
        const uploaded = await uploadChatAttachment(channelId, pendingImage.file);
        uploadedAttachmentId = uploaded.attachmentId;
        setUploadingImage(false);
      }

      const created = await channelApi.createComment(
        mode,
        projectId,
        channelId,
        postId,
        trimmed || null,
        {
          replyToCommentId: replyTarget?.commentId ?? null,
          attachmentIds: uploadedAttachmentId ? [uploadedAttachmentId] : [],
        },
      );

      const next = comments.some((c) => c.commentId === created.commentId)
        ? comments
        : [...comments, created];
      onCommentsChange?.(postId, next);

      if (created.parentCommentId) {
        setExpandedRoots((prev) => ({ ...prev, [created.parentCommentId!]: true }));
      }
      setDraft("");
      setReplyTarget(null);
      clearPendingImage();
    } catch (error) {
      if (uploadedAttachmentId) {
        void deletePendingAttachment(channelId, uploadedAttachmentId).catch(() => undefined);
      }
      toast({
        title: t("chat.channel.commentCreateError"),
        description: channelErrorMessage(error, t),
        tone: "danger",
      });
    } finally {
      setUploadingImage(false);
      setBusy(false);
    }
  };

  const handleSaveEdit = async (comment: ChatChannelPostComment) => {
    if (actionBusyId) return;
    const trimmed = editingContent.trim();
    const hasAttachment = (comment.attachments?.length ?? 0) > 0;
    if (!trimmed && !hasAttachment) return;
    if (countUnicodeCodePoints(trimmed) > 2000) {
      toast({ title: t("chat.channel.commentMaxLenError"), tone: "danger" });
      return;
    }

    setActionBusyId(comment.commentId);
    try {
      const updated = await channelApi.updateComment(
        mode,
        projectId,
        channelId,
        postId,
        comment.commentId,
        trimmed || null,
      );
      const next = comments.map((c) => (c.commentId === updated.commentId ? updated : c));
      onCommentsChange?.(postId, next);
      setEditingCommentId(null);
      setEditingContent("");
    } catch (error) {
      toast({
        title: t("chat.channel.commentUpdateError"),
        description: channelErrorMessage(error, t),
        tone: "danger",
      });
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDelete = async (comment: ChatChannelPostComment) => {
    if (actionBusyId) return;
    setActionBusyId(comment.commentId);
    try {
      await channelApi.deleteComment(mode, projectId, channelId, postId, comment.commentId);
      const isRootWithActiveReplies =
        !comment.parentCommentId &&
        comments.some((c) => c.parentCommentId === comment.commentId && !c.deleted);

      let next: ChatChannelPostComment[];
      if (isRootWithActiveReplies) {
        next = comments.map((c) =>
          c.commentId === comment.commentId
            ? {
                ...c,
                content: null,
                attachments: [],
                deleted: true,
                reactionCounts: {},
                myReaction: null,
              }
            : c,
        );
      } else {
        const remaining = comments.filter((c) => c.commentId !== comment.commentId);
        next = remaining.filter((c) => {
          if (!c.deleted) return true;
          return remaining.some((child) => child.parentCommentId === c.commentId && !child.deleted);
        });
      }

      onCommentsChange?.(postId, next);
      if (replyTarget?.commentId === comment.commentId) {
        setReplyTarget(null);
      }
    } catch (error) {
      toast({
        title: t("chat.channel.commentDeleteError"),
        description: channelErrorMessage(error, t),
        tone: "danger",
      });
    } finally {
      setActionBusyId(null);
    }
  };

  const handleReactComment = async (
    comment: ChatChannelPostComment,
    type: ChatPostReactionType,
  ) => {
    if (!canReact || reactBusyId || comment.deleted) return;
    setTrayOpenCommentId(null);
    const snapshot = comments;
    const prevCounts = { ...(comment.reactionCounts ?? {}) };
    if (comment.myReaction && (prevCounts[comment.myReaction] ?? 0) > 0) {
      const nextPrev = (prevCounts[comment.myReaction] ?? 1) - 1;
      if (nextPrev <= 0) delete prevCounts[comment.myReaction];
      else prevCounts[comment.myReaction] = nextPrev;
    }
    prevCounts[type] = (prevCounts[type] ?? 0) + 1;

    onCommentsChange?.(
      postId,
      comments.map((c) =>
        c.commentId === comment.commentId
          ? { ...c, reactionCounts: prevCounts, myReaction: type }
          : c,
      ),
    );

    setReactBusyId(comment.commentId);
    try {
      const result = await channelApi.upsertCommentReaction(
        mode,
        projectId,
        channelId,
        postId,
        comment.commentId,
        type,
      );
      onCommentsChange?.(
        postId,
        snapshot.map((c) =>
          c.commentId === comment.commentId
            ? {
                ...c,
                reactionCounts: result.reactionCounts,
                myReaction: result.myReaction,
              }
            : c,
        ),
      );
    } catch (error) {
      onCommentsChange?.(postId, snapshot);
      toast({
        title: t("chat.channel.commentReactionError"),
        description: channelErrorMessage(error, t),
        tone: "danger",
      });
    } finally {
      setReactBusyId(null);
    }
  };

  const handleRemoveCommentReaction = async (comment: ChatChannelPostComment) => {
    if (!canReact || reactBusyId || comment.deleted || !comment.myReaction) return;
    setTrayOpenCommentId(null);
    const snapshot = comments;
    const prevCounts = { ...(comment.reactionCounts ?? {}) };
    const prevType = comment.myReaction;
    if ((prevCounts[prevType] ?? 0) > 0) {
      const nextVal = (prevCounts[prevType] ?? 1) - 1;
      if (nextVal <= 0) delete prevCounts[prevType];
      else prevCounts[prevType] = nextVal;
    }

    onCommentsChange?.(
      postId,
      comments.map((c) =>
        c.commentId === comment.commentId
          ? { ...c, reactionCounts: prevCounts, myReaction: null }
          : c,
      ),
    );

    setReactBusyId(comment.commentId);
    try {
      await channelApi.removeCommentReaction(
        mode,
        projectId,
        channelId,
        postId,
        comment.commentId,
      );
    } catch (error) {
      onCommentsChange?.(postId, snapshot);
      toast({
        title: t("chat.channel.commentReactionError"),
        description: channelErrorMessage(error, t),
        tone: "danger",
      });
    } finally {
      setReactBusyId(null);
    }
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    if (!canComment || busy) return;
    const files = event.clipboardData?.files;
    if (files && files.length > 0) {
      const imageFile = Array.from(files).find((f) => f.type.startsWith("image/"));
      if (imageFile) {
        event.preventDefault();
        attachImageFile(imageFile);
        return;
      }
    }
    const items = event.clipboardData?.items;
    if (items) {
      for (const item of Array.from(items)) {
        if (item.kind === "file" && item.type.startsWith("image/")) {
          const pasted = item.getAsFile();
          if (pasted) {
            event.preventDefault();
            attachImageFile(pasted);
            return;
          }
        }
      }
    }
  };

  const startReply = (comment: ChatChannelPostComment) => {
    if (!canComment || comment.deleted) return;
    const authorLabel = comment.authorDisplayName?.trim() || t("chat.channel.unknownAuthor");
    setReplyTarget({ commentId: comment.commentId, authorDisplayName: authorLabel });
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const renderCommentNode = (c: ChatChannelPostComment, isReply: boolean) => {
    if (c.deleted) {
      return (
        <div className="inline-block rounded-2xl border border-dashed border-default bg-surface-muted/60 px-3.5 py-2 text-xs italic text-secondary">
          {t("chat.channel.commentDeletedPlaceholder")}
        </div>
      );
    }

    const cAuthor = c.authorDisplayName?.trim() || t("chat.channel.unknownAuthor");
    const isMine = Boolean(currentUserAccountId && c.authorAccountId === currentUserAccountId);
    const canEditThis = canComment && isMine;
    const canDeleteThis = (canComment && isMine) || canModerateComments;
    const isEditingThis = editingCommentId === c.commentId;
    const busyThis = actionBusyId === c.commentId;
    const reactBusyThis = reactBusyId === c.commentId;
    const commentImage = c.attachments?.[0] ?? null;
    const hasAttachment = commentImage !== null;
    const showReplyTargetMention = Boolean(
      isReply &&
        c.replyToCommentId &&
        c.replyToCommentId !== c.parentCommentId &&
        c.replyToAuthorDisplayName,
    );
    const hasTextBubbleContent = isEditingThis || Boolean(c.content) || showReplyTargetMention;

    const countsMap = c.reactionCounts ?? {};
    const reactionEntries = COMMENT_REACTIONS.filter((item) => (countsMap[item.type] ?? 0) > 0)
      .sort((a, b) => (countsMap[b.type] ?? 0) - (countsMap[a.type] ?? 0));
    const totalReactions = reactionEntries.reduce(
      (sum, item) => sum + (countsMap[item.type] ?? 0),
      0,
    );
    const activeReaction = COMMENT_REACTIONS.find((item) => item.type === c.myReaction) ?? null;
    const isTrayOpen = trayOpenCommentId === c.commentId;

    return (
      <div className="group/comment flex items-start gap-2">
        <Avatar
          name={cAuthor}
          avatarUrl={c.authorAvatarUrl}
          className={cn("relative z-10 mt-0.5 shrink-0", isReply ? "size-7" : "size-8")}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <div className="relative inline-block max-w-full">
              {hasTextBubbleContent ? (
                <div className="rounded-2xl bg-subtle/80 px-3.5 py-2">
                  <div className="text-[13px] font-semibold leading-4 text-primary">
                    {cAuthor}
                  </div>
                  {isEditingThis ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleSaveEdit(c);
                      }}
                      className="mt-1.5 flex flex-wrap items-center gap-2"
                    >
                      <input
                        type="text"
                        value={editingContent}
                        onChange={(e) => setEditingContent(e.target.value)}
                        disabled={busyThis}
                        className="focus-ring min-h-8 min-w-[180px] flex-1 rounded-control border border-default bg-surface px-2.5 py-1 text-xs text-primary"
                        autoFocus
                      />
                      <Button
                        type="submit"
                        size="sm"
                        loading={busyThis}
                        disabled={!editingContent.trim() && !hasAttachment}
                      >
                        {t("chat.channel.commentSaveBtn")}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={busyThis}
                        onClick={() => {
                          setEditingCommentId(null);
                          setEditingContent("");
                        }}
                      >
                        {t("chat.channel.cancelBtn")}
                      </Button>
                    </form>
                  ) : (
                    <div className="mt-0.5 text-[13.5px] leading-5 text-primary break-words">
                      {showReplyTargetMention ? (
                        <span className="mr-1.5 inline-block font-semibold text-brand">
                          @{c.replyToAuthorDisplayName}
                        </span>
                      ) : null}
                      {c.content ? (
                        <ChatCodeText
                          content={c.content}
                          tone="surface"
                          className="inline text-[13.5px] leading-5 text-primary"
                        />
                      ) : null}
                    </div>
                  )}
                  {commentImage ? (
                    <CommentImageAttachment
                      roomId={channelId}
                      attachment={commentImage}
                      onOpenLightbox={onOpenLightbox}
                    />
                  ) : null}
                </div>
              ) : (
                <div className="inline-block rounded-2xl bg-subtle/60 px-3 py-2">
                  <div className="text-[13px] font-semibold leading-4 text-primary">
                    {cAuthor}
                  </div>
                  {commentImage ? (
                    <CommentImageAttachment
                      roomId={channelId}
                      attachment={commentImage}
                      onOpenLightbox={onOpenLightbox}
                    />
                  ) : null}
                </div>
              )}

              {totalReactions > 0 ? (
                <div
                  aria-label={`${totalReactions}`}
                  className="absolute -bottom-2.5 right-2 z-10 inline-flex items-center gap-1 rounded-full border border-default bg-surface px-1.5 py-0.5 text-[11px] font-semibold leading-none text-secondary shadow-card"
                >
                  <span className="inline-flex items-center -space-x-0.5">
                    {reactionEntries.slice(0, 3).map((item) => (
                      <span key={item.type} aria-hidden="true" className="text-[11px] leading-none">
                        {item.emoji}
                      </span>
                    ))}
                  </span>
                  <span>{totalReactions}</span>
                </div>
              ) : null}
            </div>

            {!isEditingThis && (canEditThis || canDeleteThis) ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    disabled={busyThis}
                    aria-label={t("chat.channel.commentMenuAria")}
                    title={t("chat.channel.commentMenuAria")}
                    className="focus-ring grid size-7 shrink-0 place-items-center rounded-full text-secondary opacity-75 transition-opacity hover:bg-subtle hover:text-primary focus:opacity-100 disabled:opacity-40 sm:opacity-0 sm:group-hover/comment:opacity-100"
                  >
                    <MoreHorizontal className="size-4" aria-hidden="true" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {canEditThis ? (
                    <DropdownMenuItem
                      onSelect={() => {
                        setEditingCommentId(c.commentId);
                        setEditingContent(c.content ?? "");
                      }}
                    >
                      <Pencil className="size-3.5" aria-hidden="true" />
                      <span>{t("chat.channel.commentEditBtn")}</span>
                    </DropdownMenuItem>
                  ) : null}
                  {canDeleteThis ? (
                    <DropdownMenuItem
                      className="text-danger focus:text-danger"
                      onSelect={() => void handleDelete(c)}
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                      <span>{t("chat.channel.commentDeleteBtn")}</span>
                    </DropdownMenuItem>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>

          <div
            className={cn(
              "flex flex-wrap items-center gap-3 pl-2 text-xs",
              totalReactions > 0 ? "mt-2.5" : "mt-1",
            )}
          >
            <div
              className="relative inline-flex items-center gap-1"
              onMouseEnter={() => openReactionTray(c.commentId)}
              onMouseLeave={scheduleCloseReactionTray}
            >
              {isTrayOpen && canReact ? (
                <div className="absolute bottom-full left-0 z-30 pb-1.5">
                  <div
                    role="toolbar"
                    aria-label={t("chat.channel.commentReactPickerAria")}
                    className="flex items-center gap-2 rounded-full border border-default bg-surface px-2 py-1 shadow-elevated"
                  >
                    {COMMENT_REACTIONS.map((item) => {
                      const selected = c.myReaction === item.type;
                      const label = t(item.labelKey);
                      return (
                        <button
                          key={item.type}
                          type="button"
                          disabled={reactBusyThis}
                          title={label}
                          aria-label={label}
                          aria-pressed={selected}
                          onClick={() => {
                            if (selected) void handleRemoveCommentReaction(c);
                            else void handleReactComment(c, item.type);
                          }}
                          className={cn(
                            "focus-ring inline-flex size-8 items-center justify-center rounded-full transition-transform duration-150 hover:-translate-y-0.5 hover:scale-125 motion-reduce:transform-none",
                            selected && "bg-brand-soft ring-1 ring-brand",
                          )}
                        >
                          <span aria-hidden="true" className="text-[18px] leading-none select-none">
                            {item.emoji}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <button
                type="button"
                disabled={!canReact || reactBusyThis}
                aria-pressed={Boolean(activeReaction)}
                onClick={() => {
                  if (c.myReaction) void handleRemoveCommentReaction(c);
                  else void handleReactComment(c, "LIKE");
                }}
                className={cn(
                  "focus-ring rounded px-0.5 py-0.5 font-semibold transition-colors hover:underline disabled:cursor-not-allowed disabled:opacity-50",
                  activeReaction ? activeReaction.activeTextClass : "text-secondary hover:text-primary",
                )}
              >
                {activeReaction ? t(activeReaction.labelKey) : t("chat.channel.reactionLike")}
              </button>

              {canReact ? (
                <button
                  type="button"
                  disabled={reactBusyThis}
                  aria-label={t("chat.channel.commentReactPickerAria")}
                  aria-expanded={isTrayOpen}
                  onClick={() =>
                    setTrayOpenCommentId((prev) =>
                      prev === c.commentId ? null : c.commentId,
                    )
                  }
                  className="focus-ring grid size-6 place-items-center rounded-full text-secondary transition-colors hover:bg-subtle hover:text-primary disabled:opacity-50"
                >
                  <SmilePlus className="size-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>

            {canComment ? (
              <button
                type="button"
                disabled={busyThis}
                onClick={() => startReply(c)}
                className="focus-ring rounded px-0.5 py-0.5 font-semibold text-secondary hover:text-primary hover:underline disabled:opacity-50"
              >
                {t("chat.channel.commentReplyBtn")}
              </button>
            ) : null}

            <span className="text-[11px] text-secondary">
              {formatCommentTime(c.createdAt, locale)}
              {c.editedAt ? t("chat.channel.editedSuffix") : ""}
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="mt-3 space-y-3 border-t border-default pt-3">
      {commentsLoading ? (
        <p className="text-xs text-secondary">{t("chat.channel.commentLoading")}</p>
      ) : roots.length === 0 ? (
        <p className="text-xs text-secondary">{t("chat.channel.commentEmpty")}</p>
      ) : (
        <div className="space-y-2.5">
          {hiddenRootsCount > 0 ? (
            <button
              type="button"
              onClick={onShowAllComments}
              className="focus-ring inline-flex items-center gap-1 rounded-control px-1 py-0.5 text-xs font-semibold text-secondary hover:text-primary hover:underline"
            >
              <span>
                {t("chat.channel.commentShowPrevious").replace(
                  "{count}",
                  String(hiddenRootsCount),
                )}
              </span>
            </button>
          ) : null}

          <ul className="space-y-3">
            {visibleRoots.map((root) => {
              const replies = repliesByRoot.get(root.commentId) ?? [];
              const hasReplies = replies.length > 0;
              const isRootExpanded = Boolean(expandedRoots[root.commentId]);

              let visibleReplies: ChatChannelPostComment[] = [];
              let remainingRepliesCount = 0;
              let canCollapseReplies = false;

              if (!showAllComments) {
                if (isRootExpanded) {
                  visibleReplies = replies;
                  canCollapseReplies = hasReplies;
                } else {
                  remainingRepliesCount = replies.length;
                }
              } else if (replies.length > EXPANDED_COLLAPSED_REPLIES_LIMIT && !isRootExpanded) {
                visibleReplies = replies.slice(0, EXPANDED_COLLAPSED_REPLIES_LIMIT);
                remainingRepliesCount = replies.length - EXPANDED_COLLAPSED_REPLIES_LIMIT;
              } else {
                visibleReplies = replies;
                canCollapseReplies = replies.length > EXPANDED_COLLAPSED_REPLIES_LIMIT;
              }

              return (
                <li key={root.commentId} className="relative">
                  {hasReplies ? (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute bottom-3 left-4 top-9 w-px bg-default"
                    />
                  ) : null}

                  {renderCommentNode(root, false)}

                  {hasReplies ? (
                    <div className="mt-2 space-y-2.5">
                      {visibleReplies.map((reply) => (
                        <div key={reply.commentId} className="relative pl-10">
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute -top-2 left-4 h-6 w-5 rounded-bl-xl border-b border-l border-default"
                          />
                          {renderCommentNode(reply, true)}
                        </div>
                      ))}

                      {remainingRepliesCount > 0 ? (
                        <div className="relative pl-10">
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute -top-2 left-4 h-5 w-5 rounded-bl-xl border-b border-l border-default"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedRoots((prev) => ({
                                ...prev,
                                [root.commentId]: true,
                              }))
                            }
                            className="focus-ring inline-flex items-center gap-1.5 rounded-control px-1.5 py-0.5 text-xs font-semibold text-secondary hover:bg-subtle hover:text-primary"
                          >
                            <CornerDownRight className="size-3.5" aria-hidden="true" />
                            <span>
                              {(!showAllComments
                                ? t("chat.channel.commentRepliesCount")
                                : t("chat.channel.commentViewReplies")
                              ).replace("{count}", String(remainingRepliesCount))}
                            </span>
                            <ChevronDown className="size-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      ) : canCollapseReplies ? (
                        <div className="relative pl-10">
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute -top-2 left-4 h-5 w-5 rounded-bl-xl border-b border-l border-default"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedRoots((prev) => ({
                                ...prev,
                                [root.commentId]: false,
                              }))
                            }
                            className="focus-ring inline-flex items-center gap-1 rounded-control px-1.5 py-0.5 text-xs font-semibold text-secondary hover:bg-subtle hover:text-primary"
                          >
                            <ChevronUp className="size-3.5" aria-hidden="true" />
                            <span>{t("chat.channel.commentHideReplies")}</span>
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {canComment ? (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2">
          {replyTarget ? (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-brand/30 bg-brand-soft px-2.5 py-0.5 text-xs font-medium text-brand-strong">
              <CornerDownRight className="size-3 shrink-0" aria-hidden="true" />
              <span>
                {t("chat.channel.commentReplyingTo").replace(
                  "{name}",
                  replyTarget.authorDisplayName,
                )}
              </span>
              <button
                type="button"
                onClick={() => setReplyTarget(null)}
                aria-label={t("chat.channel.commentCancelReplyAria")}
                className="focus-ring rounded-full p-0.5 hover:bg-brand/15"
              >
                <X className="size-3" aria-hidden="true" />
              </button>
            </div>
          ) : null}

          {pendingImage ? (
            <div className="flex items-center gap-2">
              <div className="relative inline-block overflow-hidden rounded-control border border-default bg-surface-muted">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={pendingImage.previewUrl}
                  alt={pendingImage.file.name}
                  className="h-16 w-auto max-w-[140px] object-cover"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={clearPendingImage}
                  aria-label={t("chat.channel.commentRemoveImageAria")}
                  title={t("chat.channel.commentRemoveImageAria")}
                  className="focus-ring absolute right-1 top-1 grid size-5 place-items-center rounded-full bg-surface/90 text-primary shadow-sm hover:bg-surface disabled:opacity-50"
                >
                  <X className="size-3" aria-hidden="true" />
                </button>
              </div>
              {uploadingImage ? (
                <span className="inline-flex items-center gap-1 text-xs text-secondary">
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                  <span>{t("chat.channel.commentUploadingImage")}</span>
                </span>
              ) : null}
            </div>
          ) : null}

          <div className="flex items-center gap-2">
            <Avatar
              name={currentUserName?.trim() || t("chat.channel.youFallback")}
              avatarUrl={currentUserAvatarUrl}
              className="size-8 shrink-0"
            />
            <input
              ref={fileInputRef}
              type="file"
              accept={COMMENT_IMAGE_ACCEPT}
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) attachImageFile(file);
                e.target.value = "";
              }}
            />
            <div className="flex min-h-9 flex-1 items-center gap-1 rounded-full border border-default bg-canvas pl-3.5 pr-1.5">
              <input
                ref={inputRef}
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onPaste={handlePaste}
                disabled={busy}
                placeholder={t("chat.channel.commentInputPlaceholder")}
                aria-label={t("chat.channel.commentInputPlaceholder")}
                className="min-w-0 flex-1 bg-transparent py-1.5 text-sm text-primary placeholder:text-secondary focus:outline-none disabled:opacity-60"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                aria-label={t("chat.channel.commentAttachImageAria")}
                title={t("chat.channel.commentAttachImageAria")}
                className="focus-ring grid size-7 shrink-0 place-items-center rounded-full text-secondary transition-colors hover:bg-subtle hover:text-primary disabled:opacity-50"
              >
                <ImagePlus className="size-4" aria-hidden="true" />
              </button>
            </div>
            <button
              type="submit"
              disabled={busy || (!draft.trim() && !pendingImage)}
              aria-label={t("chat.channel.commentSendAria")}
              title={t("chat.channel.commentSendAria")}
              className="focus-ring grid size-9 shrink-0 place-items-center rounded-full bg-brand text-on-brand transition-colors hover:bg-brand-hover disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="size-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
