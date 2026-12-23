"use client";

import Link from "next/link";
import { ArrowUpRight, Ban, Hash, Lock } from "lucide-react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { Avatar } from "@/src/components/ui/avatar";
import { Badge } from "@/src/components/ui/badge";
import { cn } from "@/src/lib/utils";
import type { ChatSharedPostPreview } from "./types";

export type SharedPostCardVariant = "channel" | "message";

export function getSharedPostHref(preview: ChatSharedPostPreview): string | null {
  if (preview.status !== "AVAILABLE" || !preview.channelId) {
    return null;
  }
  return preview.projectId
    ? `/projects/${encodeURIComponent(preview.projectId)}/channels/${encodeURIComponent(preview.channelId)}?postId=${encodeURIComponent(preview.postId)}`
    : `/channels/${encodeURIComponent(preview.channelId)}?postId=${encodeURIComponent(preview.postId)}`;
}

function formatSharedPostTime(iso: string | null | undefined, locale: string): string {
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

export function SharedPostCard({
  preview,
  variant = "channel",
  className,
}: {
  preview: ChatSharedPostPreview;
  variant?: SharedPostCardVariant;
  className?: string;
}) {
  const { locale, t } = useI18n();
  const isMessage = variant === "message";
  const statusBaseClass = isMessage
    ? "flex w-full max-w-[340px] items-center gap-2 rounded-card border bg-surface px-3 py-2.5 text-xs text-secondary shadow-card"
    : "mt-3 flex items-center gap-2 rounded-card border bg-subtle/60 px-3.5 py-3 text-sm text-secondary";

  if (preview.status === "DELETED") {
    return (
      <div className={cn(statusBaseClass, "border-dashed border-default italic", className)}>
        <Ban className="size-4 shrink-0" aria-hidden="true" />
        <span>{t("chat.channel.sharedDeleted")}</span>
      </div>
    );
  }

  if (preview.status === "UNAVAILABLE") {
    return (
      <div className={cn(statusBaseClass, "border-default", className)}>
        <Lock className="size-4 shrink-0" aria-hidden="true" />
        <span>{t("chat.channel.sharedUnavailable")}</span>
      </div>
    );
  }

  const authorName = preview.authorDisplayName?.trim() || t("chat.channel.unknownAuthor");
  const formattedTime = formatSharedPostTime(preview.createdAt, locale);
  const originalHref = getSharedPostHref(preview);

  const cardInner = isMessage ? (
    <>
      <div className="flex items-center justify-between gap-2 border-b border-default/60 bg-subtle/40 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <Avatar
            name={authorName}
            avatarUrl={preview.authorAvatarUrl}
            className="size-6 shrink-0 text-[10px]"
          />
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-primary">{authorName}</p>
            {preview.channelName ? (
              <p className="inline-flex max-w-full items-center gap-0.5 text-[11px] font-medium text-brand-strong">
                <Hash className="size-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{preview.channelName}</span>
              </p>
            ) : null}
          </div>
        </div>
        {preview.postCategory === "ANNOUNCEMENT" ? (
          <Badge tone="brand">{t("chat.channel.announcementTag")}</Badge>
        ) : null}
      </div>

      <div className="px-3 py-2.5">
        {preview.title ? (
          <p className="line-clamp-2 text-xs font-bold leading-snug text-primary">{preview.title}</p>
        ) : null}
        {preview.contentPreview ? (
          <p
            className={cn(
              "line-clamp-2 whitespace-pre-wrap text-xs leading-relaxed text-secondary",
              preview.title && "mt-1",
            )}
          >
            {preview.contentPreview}
          </p>
        ) : !preview.title ? (
          <p className="text-xs italic text-secondary">{t("chat.channel.noPreviewContent")}</p>
        ) : null}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-default/60 px-3 py-1.5 text-[11px] text-secondary">
        <span className="truncate">{formattedTime || t("chat.channel.sharedCardFooterDefault")}</span>
        {originalHref ? (
          <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-brand-strong">
            <span>{t("chat.channel.viewOriginal")}</span>
            <ArrowUpRight className="size-3" aria-hidden="true" />
          </span>
        ) : null}
      </div>
    </>
  ) : (
    <>
      <div className="flex items-start justify-between gap-2 border-b border-default/60 bg-subtle/40 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <Avatar
            name={authorName}
            avatarUrl={preview.authorAvatarUrl}
            className="size-7 shrink-0 text-[11px]"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="truncate text-xs font-bold text-primary">{authorName}</span>
              {preview.postCategory === "ANNOUNCEMENT" ? (
                <Badge tone="brand">{t("chat.channel.announcementTag")}</Badge>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-1 text-[11px] text-secondary">
              {preview.channelName ? (
                <span className="inline-flex items-center gap-0.5 font-medium text-brand-strong">
                  <Hash className="size-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">{preview.channelName}</span>
                </span>
              ) : null}
              {preview.channelName && formattedTime ? <span aria-hidden="true">·</span> : null}
              {formattedTime ? <span>{formattedTime}</span> : null}
            </div>
          </div>
        </div>

        {originalHref ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface px-2 py-0.5 text-[11px] font-semibold text-secondary ring-1 ring-default/70 transition-colors group-hover:bg-brand-soft group-hover:text-brand-strong">
            <span>{t("chat.channel.viewOriginal")}</span>
            <ArrowUpRight className="size-3" aria-hidden="true" />
          </span>
        ) : null}
      </div>

      <div className="px-3.5 py-3">
        {preview.title ? (
          <p className="line-clamp-2 text-sm font-bold leading-snug text-primary">{preview.title}</p>
        ) : null}
        {preview.contentPreview ? (
          <p
            className={cn(
              "line-clamp-4 whitespace-pre-wrap text-sm leading-relaxed text-secondary",
              preview.title && "mt-1",
            )}
          >
            {preview.contentPreview}
          </p>
        ) : !preview.title ? (
          <p className="text-xs italic text-secondary">{t("chat.channel.noPreviewContent")}</p>
        ) : null}
      </div>
    </>
  );

  const cardShellClass = isMessage
    ? "block w-full max-w-[340px] overflow-hidden rounded-card border border-default bg-surface text-left shadow-card transition-colors"
    : "mt-3 block overflow-hidden rounded-card border border-default bg-canvas transition-colors";

  if (originalHref) {
    return (
      <Link
        href={originalHref}
        aria-label={
          preview.title
            ? t("chat.channel.openOriginalTitleAria").replace("{title}", preview.title)
            : t("chat.channel.openOriginalAria")
        }
        className={cn(
          "focus-ring group",
          cardShellClass,
          "hover:border-brand/50 hover:bg-subtle/25",
          className,
        )}
      >
        {cardInner}
      </Link>
    );
  }

  return <div className={cn(cardShellClass, className)}>{cardInner}</div>;
}
