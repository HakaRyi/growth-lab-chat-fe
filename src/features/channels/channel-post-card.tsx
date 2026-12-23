"use client";

import {
  Ban,
  Megaphone,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Share2,
  ThumbsUp,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { useToast } from "@/src/components/providers/toast-provider";
import { Avatar } from "@/src/components/ui/avatar";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/src/components/ui/dropdown-menu";
import { ChatCodeText } from "@/src/features/chat/chat-code-text";
import { type LightboxImageItem } from "@/src/features/chat/chat-image-attachments";
import type { TranslationKey } from "@/src/lib/i18n/messages";
import { cn } from "@/src/lib/utils";
import { ChannelPostAttachments } from "./channel-post-attachments";
import { ChannelPostComments } from "./channel-post-comments";
import { plainTextToEditorHtml } from "./channel-rich-text";
import { ChannelRichTextContent } from "./channel-rich-text-editor";
import { channelApi, channelErrorMessage } from "./channel-service";
import { SharedPostCard } from "./shared-post-card";
import type {
  ChannelScopeMode,
  ChatChannelMember,
  ChatChannelPost,
  ChatChannelPostComment,
  ChatPostReactionType,
} from "./types";

const REACTIONS: ReadonlyArray<{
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

function formatDateTime(iso: string | null | undefined, locale: string): string {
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

export function ChannelPostCard({
  mode,
  projectId,
  post,
  canEdit,
  canDelete,
  canPin = false,
  canReact,
  canShare,
  canComment,
  canModerateComments,
  reactBusy,
  pinBusy = false,
  highlighted = false,
  currentUserAccountId,
  currentUserName,
  currentUserAvatarUrl,
  channelMembers = [],
  comments,
  commentVersion = 0,
  onEdit,
  onDelete,
  onTogglePin,
  onOpenLightbox,
  onReact,
  onRemoveReaction,
  onShare,
  onCommentsChange,
}: {
  mode: ChannelScopeMode;
  projectId: string | null;
  post: ChatChannelPost;
  canEdit: boolean;
  canDelete: boolean;
  canPin?: boolean;
  canReact: boolean;
  canShare: boolean;
  canComment: boolean;
  canModerateComments: boolean;
  reactBusy: boolean;
  pinBusy?: boolean;
  highlighted?: boolean;
  currentUserAccountId?: string | null;
  currentUserName?: string | null;
  currentUserAvatarUrl?: string | null;
  channelMembers?: ChatChannelMember[];
  comments?: ChatChannelPostComment[];
  commentVersion?: number;
  onEdit: (post: ChatChannelPost) => void;
  onDelete: (post: ChatChannelPost) => void;
  onTogglePin?: (post: ChatChannelPost) => void;
  onOpenLightbox?: (items: LightboxImageItem[], initialIndex: number) => void;
  onReact: (post: ChatChannelPost, type: ChatPostReactionType) => void;
  onRemoveReaction: (post: ChatChannelPost) => void;
  onShare: (post: ChatChannelPost) => void;
  onCommentsChange?: (postId: string, comments: ChatChannelPostComment[]) => void;
}) {
  const { locale, t } = useI18n();
  const { toast } = useToast();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [userToggledComments, setUserToggledComments] = useState<boolean | null>(null);
  const [showAllComments, setShowAllComments] = useState(false);
  const [focusCommentSignal, setFocusCommentSignal] = useState(0);
  const [commentsLoadFailed, setCommentsLoadFailed] = useState(false);
  const memberNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const member of channelMembers) {
      map.set(member.accountId, member.displayName?.trim() || member.accountId.slice(0, 8));
    }
    return map;
  }, [channelMembers]);
  const mentionLabels = useMemo(() => {
    const labels: string[] = [];
    if (post.mentionAll) labels.push("@all");
    for (const accountId of post.mentionedAccountIds ?? []) {
      const label = memberNameById.get(accountId);
      if (label) labels.push(`@${label}`);
    }
    return labels;
  }, [memberNameById, post.mentionAll, post.mentionedAccountIds]);
  const commentList = comments ?? [];
  const commentsLoaded = comments !== undefined;
  const closeTimerRef = useRef<number | null>(null);
  const reactionWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!pickerOpen) return;
    function onDocClick(event: MouseEvent) {
      if (!reactionWrapRef.current?.contains(event.target as Node)) {
        setPickerOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setPickerOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [pickerOpen]);

  const isAnnouncement = post.postCategory === "ANNOUNCEMENT";
  const commentsEnabled = !isAnnouncement;
  const hasComments = (post.commentCount ?? 0) > 0;
  const commentsOpen =
    commentsEnabled &&
    !post.deleted &&
    (userToggledComments !== null ? userToggledComments : hasComments);
  const isCommentsLoading = commentsOpen && !commentsLoaded && !commentsLoadFailed;

  useEffect(() => {
    if (!commentsOpen || isAnnouncement || post.deleted) return;
    let active = true;
    void channelApi
      .listComments(mode, projectId, post.channelId, post.postId)
      .then((items) => {
        if (!active) return;
        setCommentsLoadFailed(false);
        const list = Array.isArray(items) ? items : [];
        onCommentsChange?.(post.postId, list);
      })
      .catch((error) => {
        if (!active) return;
        setCommentsLoadFailed(true);
        toast({
          title: t("chat.channel.commentLoadError"),
          description: channelErrorMessage(error, t),
          tone: "danger",
        });
      });
    return () => {
      active = false;
    };
  }, [
    commentsOpen,
    commentVersion,
    mode,
    onCommentsChange,
    isAnnouncement,
    post.channelId,
    post.deleted,
    post.postId,
    projectId,
    t,
    toast,
  ]);

  const openTray = () => {
    if (!canReact || reactBusy) return;
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setPickerOpen(true);
  };

  const scheduleCloseTray = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      setPickerOpen(false);
    }, 180);
  };

  const authorName = post.authorDisplayName?.trim() || t("chat.channel.unknownAuthor");

  if (post.deleted) {
    return (
      <article
        id={`post-${post.postId}`}
        className={cn(
          "rounded-card border bg-surface p-4 shadow-card transition-all",
          highlighted ? "border-brand ring-2 ring-brand/35" : "border-default",
        )}
      >
        <div className="flex items-center gap-3">
          <Avatar name={authorName} avatarUrl={post.authorAvatarUrl} className="size-8" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-primary">{authorName}</span>
              <span className="text-xs text-secondary">{formatDateTime(post.createdAt, locale)}</span>
            </div>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2 rounded-control border border-dashed border-default bg-subtle/60 px-3 py-2.5 text-sm italic text-secondary">
          <Ban className="size-4 shrink-0" aria-hidden="true" />
          <span>{t("chat.channel.postDeletedBanner")}</span>
        </div>
      </article>
    );
  }

  const isPinned = Boolean(post.pinnedAt);
  const postAttachments = post.attachments ?? [];
  const showMenu = canEdit || canDelete || Boolean(canPin && onTogglePin);
  const activeReaction = REACTIONS.find((item) => item.type === post.myReaction) ?? null;
  const reactionSummary = REACTIONS.filter((item) => (post.reactionCounts[item.type] ?? 0) > 0);
  const displayedCommentCount =
    typeof post.commentCount === "number" ? post.commentCount : commentList.length;
  const actionCount = 1 + (commentsEnabled ? 1 : 0) + (canShare ? 1 : 0);

  const handleExpandAllComments = () => {
    setCommentsLoadFailed(false);
    setUserToggledComments(true);
    setShowAllComments(true);
    setFocusCommentSignal((prev) => prev + 1);
  };

  const handleToggleComments = () => {
    setCommentsLoadFailed(false);
    if (!commentsOpen) {
      setUserToggledComments(true);
      setShowAllComments(true);
      setFocusCommentSignal((prev) => prev + 1);
      return;
    }
    if (!showAllComments && displayedCommentCount > 3) {
      setShowAllComments(true);
      setFocusCommentSignal((prev) => prev + 1);
      return;
    }
    setUserToggledComments(false);
  };

  return (
    <article
      id={`post-${post.postId}`}
      className={cn(
        "rounded-card border bg-surface shadow-card transition-all",
        highlighted
          ? "border-brand ring-2 ring-brand/35"
          : isAnnouncement
            ? "border-brand/40"
            : "border-default",
      )}
    >
      {isAnnouncement ? (
        <div className="flex items-center gap-2 rounded-t-card border-b border-brand/20 bg-brand-soft px-4 py-1.5 text-xs font-bold uppercase tracking-wide text-brand-strong">
          <Megaphone className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{t("chat.channel.announcementBanner")}</span>
        </div>
      ) : null}

      <div className="p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <Avatar name={authorName} avatarUrl={post.authorAvatarUrl} className="size-9" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-primary">{authorName}</span>
              {post.sharedPost ? (
                <span className="inline-flex items-center gap-1 text-xs text-secondary">
                  <Share2 className="size-3 shrink-0" aria-hidden="true" />
                  <span>{t("chat.channel.sharedByAction")}</span>
                </span>
              ) : post.postCategory === "GENERAL" ? (
                <Badge tone="neutral">{t("chat.channel.categoryGeneralBadge")}</Badge>
              ) : null}
              {isPinned ? (
                <Badge tone="brand">
                  <Pin className="size-3" aria-hidden="true" />
                  <span>{t("chat.channel.pinnedBadge")}</span>
                </Badge>
              ) : null}
            </div>
            <p className="mt-0.5 text-xs text-secondary">
              {formatDateTime(post.createdAt, locale)}
              {post.editedAt ? t("chat.channel.editedSuffix") : ""}
            </p>
          </div>

          {showMenu ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="icon" aria-label={t("chat.channel.postMenuAria")}>
                  <MoreHorizontal className="size-4" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {canPin && onTogglePin ? (
                  <DropdownMenuItem disabled={pinBusy} onSelect={() => onTogglePin(post)}>
                    {isPinned ? (
                      <>
                        <PinOff className="size-4 text-secondary" aria-hidden="true" />
                        <span>{t("chat.channel.unpinPostAction")}</span>
                      </>
                    ) : (
                      <>
                        <Pin className="size-4 text-secondary" aria-hidden="true" />
                        <span>{t("chat.channel.pinPostAction")}</span>
                      </>
                    )}
                  </DropdownMenuItem>
                ) : null}
                {canEdit ? (
                  <DropdownMenuItem onSelect={() => onEdit(post)}>
                    <Pencil className="size-4 text-secondary" aria-hidden="true" />
                    <span>{t("chat.channel.editPost")}</span>
                  </DropdownMenuItem>
                ) : null}
                {canDelete ? (
                  <DropdownMenuItem onSelect={() => onDelete(post)} className="text-danger">
                    <Trash2 className="size-4" aria-hidden="true" />
                    <span>{t("chat.channel.deletePost")}</span>
                  </DropdownMenuItem>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>

        {post.title ? (
          <h3 className="mt-3 text-base font-bold leading-snug text-primary">{post.title}</h3>
        ) : null}

        {post.contentHtml ? (
          <ChannelRichTextContent
            html={post.contentHtml}
            fallbackPlainText={post.content}
            mentionLabels={mentionLabels}
            className="mt-2"
          />
        ) : post.content ? (
          mentionLabels.length > 0 && !post.content.includes("`") ? (
            <ChannelRichTextContent
              html={plainTextToEditorHtml(post.content)}
              fallbackPlainText={post.content}
              mentionLabels={mentionLabels}
              className="mt-2"
            />
          ) : (
            <ChatCodeText
              content={post.content}
              tone="surface"
              className="mt-2 text-sm leading-6 text-primary"
            />
          )
        ) : null}

        {postAttachments.length > 0 ? (
          <div className="mt-3">
            <ChannelPostAttachments
              roomId={post.channelId}
              attachments={postAttachments}
              onOpenLightbox={onOpenLightbox ?? (() => undefined)}
            />
          </div>
        ) : null}

        {post.sharedPost ? <SharedPostCard preview={post.sharedPost} variant="channel" /> : null}

        {/* Reaction summary & comment count row */}
        {reactionSummary.length > 0 || commentsEnabled ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-secondary">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t("chat.channel.reactionGroupAria")}>
              {reactionSummary.map((item) => {
                const count = post.reactionCounts[item.type] ?? 0;
                const isMine = post.myReaction === item.type;
                const reactionLabel = t(item.labelKey);
                return (
                  <button
                    key={item.type}
                    type="button"
                    disabled={!canReact || reactBusy}
                    onClick={() => (isMine ? onRemoveReaction(post) : onReact(post, item.type))}
                    aria-label={`${reactionLabel}: ${count}`}
                    title={reactionLabel}
                    className={cn(
                      "focus-ring inline-flex min-h-6 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold leading-none transition-colors disabled:cursor-not-allowed disabled:opacity-70",
                      isMine
                        ? "border-brand/40 bg-brand-soft text-brand-strong"
                        : "border-default bg-subtle/70 text-primary hover:bg-subtle",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className="inline-flex size-4 items-center justify-center text-[13px] leading-none select-none"
                    >
                      {item.emoji}
                    </span>
                    <span>{count}</span>
                  </button>
                );
              })}
            </div>

            {commentsEnabled ? (
              <button
                type="button"
                onClick={handleExpandAllComments}
                className="focus-ring rounded px-1 py-0.5 text-xs font-medium text-secondary hover:text-primary hover:underline"
              >
                {displayedCommentCount > 0
                  ? t("chat.channel.commentCount").replace("{count}", String(displayedCommentCount))
                  : t("chat.channel.commentCountZero")}
              </button>
            ) : null}
          </div>
        ) : null}

        {/* Action bar */}
        <div
          className={cn(
            "mt-2.5 grid gap-1 border-t border-default pt-2",
            actionCount === 3 ? "grid-cols-3" : actionCount === 2 ? "grid-cols-2" : "grid-cols-1",
          )}
        >
          <div
            ref={reactionWrapRef}
            className="relative"
            onMouseEnter={openTray}
            onMouseLeave={scheduleCloseTray}
          >
            {pickerOpen && canReact ? (
              <div className="absolute bottom-full left-0 z-20 pb-2">
                <div
                  role="toolbar"
                  aria-label={t("chat.channel.reactionTrayAria")}
                  className="flex items-center gap-1 rounded-full border border-default bg-surface px-2 py-1.5 shadow-elevated"
                >
                  {REACTIONS.map((item) => {
                    const selected = post.myReaction === item.type;
                    const reactionLabel = t(item.labelKey);
                    return (
                      <button
                        key={item.type}
                        type="button"
                        disabled={reactBusy}
                        title={reactionLabel}
                        aria-label={reactionLabel}
                        aria-pressed={selected}
                        onClick={() => {
                          setPickerOpen(false);
                          if (selected) onRemoveReaction(post);
                          else onReact(post, item.type);
                        }}
                        className={cn(
                          "focus-ring inline-flex size-9 items-center justify-center rounded-full transition-transform duration-150 hover:-translate-y-1 hover:scale-125 motion-reduce:transform-none",
                          selected && "bg-brand-soft ring-1 ring-brand",
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className="inline-flex size-6 items-center justify-center text-[20px] leading-none select-none"
                        >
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
              disabled={!canReact || reactBusy}
              aria-pressed={Boolean(activeReaction)}
              aria-expanded={canReact ? pickerOpen : undefined}
              onClick={() => {
                setPickerOpen(false);
                if (post.myReaction) onRemoveReaction(post);
                else onReact(post, "LIKE");
              }}
              className={cn(
                "focus-ring inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-control px-2 text-sm font-semibold leading-none transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                activeReaction
                  ? cn("bg-subtle/60 hover:bg-subtle", activeReaction.activeTextClass)
                  : "text-secondary hover:bg-subtle hover:text-primary",
              )}
            >
              {activeReaction ? (
                <>
                  <span
                    aria-hidden="true"
                    className="inline-flex size-4 shrink-0 items-center justify-center text-[15px] leading-none select-none"
                  >
                    {activeReaction.emoji}
                  </span>
                  <span>{t(activeReaction.labelKey)}</span>
                </>
              ) : (
                <>
                  <ThumbsUp className="size-4 shrink-0" aria-hidden="true" />
                  <span>{t("chat.channel.reactionLike")}</span>
                </>
              )}
            </button>
          </div>

          {commentsEnabled ? (
            <button
              type="button"
              aria-expanded={commentsOpen}
              onClick={handleToggleComments}
              className={cn(
                "focus-ring inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-control px-2 text-sm font-semibold leading-none transition-colors",
                commentsOpen
                  ? "bg-subtle text-primary"
                  : "text-secondary hover:bg-subtle hover:text-primary",
              )}
            >
              <MessageCircle className="size-4 shrink-0" aria-hidden="true" />
              <span>{t("chat.channel.commentBtn")}</span>
            </button>
          ) : null}

          {canShare ? (
            <button
              type="button"
              onClick={() => onShare(post)}
              className="focus-ring inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-control px-2 text-sm font-semibold leading-none text-secondary transition-colors hover:bg-subtle hover:text-primary"
            >
              <Share2 className="size-4 shrink-0" aria-hidden="true" />
              <span>{t("chat.channel.shareBtn")}</span>
            </button>
          ) : null}
        </div>

        {/* Channel Post Comments */}
        {commentsEnabled && commentsOpen ? (
          <ChannelPostComments
            mode={mode}
            projectId={projectId}
            channelId={post.channelId}
            postId={post.postId}
            comments={commentList}
            commentsLoading={isCommentsLoading}
            canComment={canComment}
            canReact={canReact}
            canModerateComments={canModerateComments}
            showAllComments={showAllComments}
            onShowAllComments={() => setShowAllComments(true)}
            focusInputSignal={focusCommentSignal}
            currentUserAccountId={currentUserAccountId}
            currentUserName={currentUserName}
            currentUserAvatarUrl={currentUserAvatarUrl}
            onCommentsChange={onCommentsChange}
            onOpenLightbox={onOpenLightbox}
          />
        ) : null}
      </div>
    </article>
  );
}
