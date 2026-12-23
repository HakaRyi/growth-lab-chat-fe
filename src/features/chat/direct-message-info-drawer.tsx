"use client";

import {
  Bell,
  BellOff,
  Bookmark,
  CheckCheck,
  MessageSquare,
  Palette,
  RefreshCw,
  X,
} from "lucide-react";
import { useState } from "react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { Avatar } from "@/src/components/ui/avatar";
import { Badge } from "@/src/components/ui/badge";
import { cn } from "@/src/lib/utils";
import { chatAttachmentApi } from "./chat-attachment-service";
import type { LightboxImageItem } from "./chat-image-attachments";
import { ChatSharedMediaSection } from "./chat-shared-media-section";
import { publishChatDmRoomsChanged } from "./chat-service";
import type { DirectMessageRoom } from "./types";

export function DirectMessageInfoDrawer({
  open,
  room,
  displayName,
  email,
  avatarUrl,
  unreadCount,
  refreshKey = 0,
  onOpenLightbox,
  onClose,
  onMarkAllRead,
  onRefresh,
  onOpenAppearance,
}: {
  open: boolean;
  room: DirectMessageRoom | null;
  displayName: string;
  email: string | null;
  avatarUrl: string | null;
  unreadCount: number;
  refreshKey?: string | number;
  onOpenLightbox?: (items: LightboxImageItem[], activeIndex: number) => void;
  onClose: () => void;
  onMarkAllRead: () => Promise<void>;
  onRefresh: () => Promise<void>;
  onOpenAppearance?: () => void;
}) {
  const { t } = useI18n();
  const [markingRead, setMarkingRead] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [togglingMute, setTogglingMute] = useState(false);
  const [mutedOverride, setMutedOverride] = useState<{
    roomId: string;
    muted: boolean;
  } | null>(null);
  const [muteFeedback, setMuteFeedback] = useState<{
    tone: "info" | "error";
    text: string;
  } | null>(null);

  if (!open) return null;

  const isSelfChat = Boolean(room?.isSelfChat);
  const isMuted =
    room && mutedOverride?.roomId === room.roomId
      ? mutedOverride.muted
      : Boolean(room?.muted);

  async function handleToggleMute() {
    if (!room || isSelfChat || togglingMute) return;
    const nextMuted = !isMuted;
    setTogglingMute(true);
    setMuteFeedback(null);
    try {
      const updated = await chatAttachmentApi.setRoomMute(
        room.roomId,
        nextMuted,
      );
      setMutedOverride({ roomId: room.roomId, muted: updated.muted });
      publishChatDmRoomsChanged();
      setMuteFeedback({
        tone: "info",
        text: updated.muted
          ? t("chat.ops.mutedDmNotice")
          : t("chat.ops.unmutedDmNotice"),
      });
    } catch (err) {
      setMuteFeedback({
        tone: "error",
        text: err instanceof Error ? err.message : t("chat.ops.muteError"),
      });
    } finally {
      setTogglingMute(false);
    }
  }

  async function handleMarkRead() {
    setMarkingRead(true);
    try {
      await onMarkAllRead();
    } finally {
      setMarkingRead(false);
    }
  }

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={onClose}
        aria-label={t("chat.drawer.close")}
        className="fixed inset-0 z-20 bg-overlay xl:hidden"
      />
      <aside
        aria-label={t("chat.drawer.title")}
        className="fixed inset-y-0 right-0 top-topbar z-30 flex w-[min(340px,100vw)] shrink-0 flex-col justify-between border-l border-default bg-surface p-4 xl:static xl:top-auto xl:z-10 xl:h-full xl:w-[340px]"
      >
        <div className="min-h-0 overflow-y-auto">
          <div className="flex items-center justify-between border-b border-default pb-3">
            <h2 className="text-sm font-bold text-primary">
              {t("chat.drawer.title")}
            </h2>
            <button
              type="button"
              onClick={onClose}
              title={t("chat.drawer.close")}
              aria-label={t("chat.drawer.close")}
              className="focus-ring grid size-7 place-items-center rounded-control text-secondary transition-colors hover:bg-subtle hover:text-primary"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-col items-center pt-5 text-center">
            {isSelfChat ? (
              <span className="grid size-16 place-items-center rounded-full bg-brand-soft text-brand-strong">
                <Bookmark className="size-7" aria-hidden="true" />
              </span>
            ) : (
              <Avatar
                name={displayName}
                avatarUrl={avatarUrl}
                className="size-16 text-xl"
              />
            )}
            <h3 className="mt-3 text-base font-bold text-primary">
              {displayName}
            </h3>
            {email ? (
              <span className="mt-0.5 font-mono text-xs text-secondary">
                {email}
              </span>
            ) : null}
            <div className="mt-2">
              <Badge tone="brand">
                {isSelfChat
                  ? t("chat.room.selfBadge")
                  : t("chat.room.dmBadge")}
              </Badge>
            </div>
          </div>

          <div className="mt-4 flex items-start gap-2.5 rounded-card border border-default bg-canvas p-3 text-xs text-secondary">
            <MessageSquare
              className="mt-0.5 size-4 shrink-0 text-brand"
              aria-hidden="true"
            />
            <span>
              {isSelfChat
                ? t("chat.drawer.selfScopeNote")
                : t("chat.drawer.scopeNote")}
            </span>
          </div>

          <div className="mt-5 space-y-1">
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary">
              {t("chat.drawer.utilities")}
            </p>
            {room && !isSelfChat ? (
              <div className="mb-2 rounded-card border border-default bg-canvas p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    {isMuted ? (
                      <BellOff
                        className="size-4 shrink-0 text-secondary"
                        aria-hidden="true"
                      />
                    ) : (
                      <Bell
                        className="size-4 shrink-0 text-brand"
                        aria-hidden="true"
                      />
                    )}
                    <span className="truncate text-xs font-semibold text-primary">
                      {isMuted
                        ? t("chat.ops.unmuteRoom")
                        : t("chat.ops.muteRoom")}
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isMuted}
                    disabled={togglingMute}
                    onClick={() => void handleToggleMute()}
                    aria-label={
                      isMuted
                        ? t("chat.ops.unmuteRoom")
                        : t("chat.ops.muteRoom")
                    }
                    className={cn(
                      "focus-ring relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-50",
                      isMuted ? "bg-brand" : "bg-default",
                    )}
                  >
                    <span
                      className={cn(
                        "inline-block size-3.5 rounded-full bg-surface shadow-sm transition-transform",
                        isMuted ? "translate-x-4.5" : "translate-x-1",
                      )}
                    />
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-secondary">
                  {t("chat.ops.muteDmDescription")}
                </p>
                {muteFeedback ? (
                  <p
                    role={muteFeedback.tone === "error" ? "alert" : "status"}
                    className={cn(
                      "mt-1.5 text-[11px] font-medium",
                      muteFeedback.tone === "error"
                        ? "text-danger-strong"
                        : "text-brand-strong",
                    )}
                  >
                    {muteFeedback.text}
                  </p>
                ) : null}
              </div>
            ) : null}
            {room && onOpenAppearance ? (
              <button
                type="button"
                onClick={onOpenAppearance}
                className="focus-ring group flex w-full items-center gap-2.5 rounded-control px-2.5 py-2 text-left text-xs font-medium text-primary transition-colors hover:bg-subtle"
              >
                <Palette
                  className="size-4 shrink-0 text-secondary group-hover:text-brand"
                  aria-hidden="true"
                />
                <span>{t("chat.appearance.openButton")}</span>
              </button>
            ) : null}
            <button
              type="button"
              disabled={markingRead || unreadCount === 0}
              onClick={() => void handleMarkRead()}
              className="focus-ring group flex w-full items-center gap-2.5 rounded-control px-2.5 py-2 text-left text-xs font-medium text-primary transition-colors hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CheckCheck
                className="size-4 shrink-0 text-secondary group-hover:text-brand"
                aria-hidden="true"
              />
              <span>
                {unreadCount === 0
                  ? t("chat.drawer.markedRead")
                  : t("chat.drawer.markAllRead")}
              </span>
            </button>

            <button
              type="button"
              disabled={refreshing}
              onClick={() => void handleRefresh()}
              className="focus-ring group flex w-full items-center gap-2.5 rounded-control px-2.5 py-2 text-left text-xs font-medium text-primary transition-colors hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw
                className={cn(
                  "size-4 shrink-0 text-secondary group-hover:text-brand",
                  refreshing && "animate-spin motion-reduce:animate-none",
                )}
                aria-hidden="true"
              />
              <span>{t("chat.drawer.refresh")}</span>
            </button>
          </div>

          <div className="mt-4">
            <ChatSharedMediaSection
              roomId={room?.roomId ?? null}
              open={open}
              refreshKey={refreshKey}
              defaultExpanded
              onOpenLightbox={onOpenLightbox}
            />
          </div>
        </div>

        <div className="mt-4 border-t border-default pt-3 text-center text-[11px] text-secondary">
          {t("chat.drawer.footer")}
        </div>
      </aside>
    </>
  );
}
