"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  FileEdit,
  Paperclip,
  Pencil,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { Avatar } from "@/src/components/ui/avatar";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { EmptyState } from "@/src/components/ui/empty-state";
import { Skeleton } from "@/src/components/ui/skeleton";
import type { TranslationKey } from "@/src/lib/i18n/messages";
import { cn } from "@/src/lib/utils";
import {
  canDeleteUnpublishedPost,
  canManageUnpublishedPost,
  type ChannelPermissionInput,
} from "./channel-permissions";
import { ChannelRichTextContent } from "./channel-rich-text-editor";
import type { ChatChannelPost, ChatChannelPostStatus } from "./types";

type DraftFilterValue = "ALL" | "DRAFT" | "SCHEDULED" | "ACTION_REQUIRED" | "PUBLISH_FAILED";

const STATUS_BADGE_MAP: Record<
  Exclude<ChatChannelPostStatus, "PUBLISHED">,
  { tone: "neutral" | "brand" | "warning" | "danger"; labelKey: TranslationKey }
> = {
  DRAFT: { tone: "neutral", labelKey: "chat.channel.draftStatusDraft" },
  SCHEDULED: { tone: "brand", labelKey: "chat.channel.draftStatusScheduled" },
  PUBLISHING: { tone: "brand", labelKey: "chat.channel.draftStatusScheduled" },
  ACTION_REQUIRED: { tone: "warning", labelKey: "chat.channel.draftStatusActionRequired" },
  PUBLISH_FAILED: { tone: "danger", labelKey: "chat.channel.draftStatusPublishFailed" },
};

const FILTER_OPTIONS: ReadonlyArray<{ value: DraftFilterValue; labelKey: TranslationKey }> = [
  { value: "ALL", labelKey: "chat.channel.draftFilterAll" },
  { value: "DRAFT", labelKey: "chat.channel.draftStatusDraft" },
  { value: "SCHEDULED", labelKey: "chat.channel.draftStatusScheduled" },
  { value: "ACTION_REQUIRED", labelKey: "chat.channel.draftStatusActionRequired" },
  { value: "PUBLISH_FAILED", labelKey: "chat.channel.draftStatusPublishFailed" },
];

function formatTimezoneLabel(timeZone: string | null | undefined): string {
  if (!timeZone) return "";
  if (timeZone === "Asia/Ho_Chi_Minh" || timeZone === "Asia/Saigon") {
    return "Asia/Vietnam (UTC+7)";
  }
  return timeZone;
}

function formatScheduledTime(
  iso: string | null | undefined,
  timeZone: string | null | undefined,
  locale: string,
): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: timeZone || undefined,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(date);
  }
}

export function ChannelDraftsPanel({
  posts,
  loading,
  permissionInput,
  busyPostId,
  onEdit,
  onReschedule,
  onCancelSchedule,
  onPublishNow,
  onDelete,
}: {
  posts: ChatChannelPost[];
  loading: boolean;
  permissionInput: ChannelPermissionInput;
  busyPostId: string | null;
  onEdit: (post: ChatChannelPost) => void;
  onReschedule: (post: ChatChannelPost) => void;
  onCancelSchedule: (post: ChatChannelPost) => void;
  onPublishNow: (post: ChatChannelPost) => void;
  onDelete: (post: ChatChannelPost) => void;
}) {
  const { locale, t } = useI18n();
  const [filter, setFilter] = useState<DraftFilterValue>("ALL");

  const filteredPosts = useMemo(() => {
    if (filter === "ALL") return posts;
    return posts.filter((post) => (post.publicationStatus ?? "DRAFT") === filter);
  }, [filter, posts]);

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("chat.channel.tabDrafts")}>
        {FILTER_OPTIONS.map((option) => {
          const count =
            option.value === "ALL"
              ? posts.length
              : posts.filter((p) => (p.publicationStatus ?? "DRAFT") === option.value).length;
          const active = filter === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => setFilter(option.value)}
              aria-pressed={active}
              className={cn(
                "focus-ring inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                active
                  ? "border-brand bg-brand-soft text-brand-strong"
                  : "border-default bg-surface text-secondary hover:bg-subtle hover:text-primary",
              )}
            >
              <span>{t(option.labelKey)}</span>
              {count > 0 ? <span className="font-mono text-[11px] opacity-80">{count}</span> : null}
            </button>
          );
        })}
      </div>

      {filteredPosts.length === 0 ? (
        <EmptyState
          icon={FileEdit}
          title={t("chat.channel.draftEmptyTitle")}
          description={t("chat.channel.draftEmptyDesc")}
        />
      ) : (
        <div className="space-y-3">
          {filteredPosts.map((post) => {
            const status = (post.publicationStatus ?? "DRAFT") as Exclude<ChatChannelPostStatus, "PUBLISHED">;
            const statusMeta = STATUS_BADGE_MAP[status] ?? STATUS_BADGE_MAP.DRAFT;
            const canManage = canManageUnpublishedPost(permissionInput, post);
            const canDelete = canDeleteUnpublishedPost(permissionInput, post);
            const isBusy = busyPostId === post.postId;
            const authorLabel = post.authorDisplayName?.trim() || t("chat.channel.unknownAuthor");
            const scheduleDisplay = formatScheduledTime(post.scheduledAt, post.scheduleTimezone, locale);

            return (
              <article
                key={post.postId}
                className="rounded-card border border-default bg-surface p-4 shadow-subtle"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar name={authorLabel} avatarUrl={post.authorAvatarUrl} className="size-8 shrink-0" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold text-primary">{authorLabel}</span>
                        <Badge tone={statusMeta.tone}>{t(statusMeta.labelKey)}</Badge>
                        {post.postCategory === "ANNOUNCEMENT" ? (
                          <Badge tone="brand">{t("chat.channel.announcementTag")}</Badge>
                        ) : null}
                      </div>
                      {post.scheduledAt ? (
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-secondary">
                          <CalendarClock className="size-3.5 shrink-0 text-brand" aria-hidden="true" />
                          <span>
                            {scheduleDisplay}
                            {post.scheduleTimezone ? ` (${formatTimezoneLabel(post.scheduleTimezone)})` : ""}
                          </span>
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>

                {post.title ? (
                  <h3 className="mt-3 text-base font-bold text-primary">{post.title}</h3>
                ) : null}

                {post.contentHtml ? (
                  <div className="mt-2 line-clamp-4 text-sm text-primary">
                    <ChannelRichTextContent
                      html={post.contentHtml}
                      fallbackPlainText={post.content}
                    />
                  </div>
                ) : post.content ? (
                  <p className="mt-2 line-clamp-4 whitespace-pre-wrap text-sm text-primary">{post.content}</p>
                ) : null}

                {post.attachments && post.attachments.length > 0 ? (
                  <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-subtle px-2.5 py-0.5 text-xs text-secondary">
                    <Paperclip className="size-3.5" aria-hidden="true" />
                    <span>
                      {t("chat.channel.attachmentCountPill").replace("{count}", String(post.attachments.length))}
                    </span>
                  </p>
                ) : null}

                {status === "ACTION_REQUIRED" ? (
                  <div className="mt-3 flex items-start gap-2 rounded-control border border-warning/40 bg-warning-soft px-3 py-2 text-xs text-warning-strong">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <span>{t("chat.channel.draftActionRequiredHint")}</span>
                  </div>
                ) : null}

                {status === "PUBLISH_FAILED" && post.publishFailureReason ? (
                  <div className="mt-3 rounded-control border border-danger/40 bg-danger-soft px-3 py-2 text-xs text-danger-strong">
                    {post.publishFailureReason}
                  </div>
                ) : null}

                {canManage || canDelete ? (
                  <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-default/60 pt-3">
                    {canManage ? (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant="subtle"
                          disabled={isBusy}
                          onClick={() => onEdit(post)}
                        >
                          <Pencil className="size-3.5" aria-hidden="true" />
                          <span>{t("chat.channel.commentEditBtn")}</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={isBusy}
                          onClick={() => onReschedule(post)}
                        >
                          <CalendarClock className="size-3.5" aria-hidden="true" />
                          <span>
                            {status === "SCHEDULED"
                              ? t("chat.channel.rescheduleBtn")
                              : t("chat.channel.scheduleBtn")}
                          </span>
                        </Button>
                        {status === "SCHEDULED" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            loading={isBusy}
                            onClick={() => onCancelSchedule(post)}
                          >
                            <XCircle className="size-3.5" aria-hidden="true" />
                            <span>{t("chat.channel.cancelScheduleBtn")}</span>
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          size="sm"
                          loading={isBusy}
                          onClick={() => onPublishNow(post)}
                        >
                          <Send className="size-3.5" aria-hidden="true" />
                          <span>{t("chat.channel.publishNowBtn")}</span>
                        </Button>
                      </>
                    ) : null}
                    {canDelete ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="danger"
                        disabled={isBusy}
                        onClick={() => onDelete(post)}
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                        <span>{t("chat.channel.commentDeleteBtn")}</span>
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
