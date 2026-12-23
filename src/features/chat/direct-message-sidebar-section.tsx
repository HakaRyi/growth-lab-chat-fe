"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bookmark,
  ChevronDown,
  ChevronRight,
  MessageSquare,
  Plus,
} from "lucide-react";
import { useState } from "react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { Avatar } from "@/src/components/ui/avatar";
import { Button } from "@/src/components/ui/button";
import { Skeleton } from "@/src/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/src/components/ui/tooltip";
import { cn } from "@/src/lib/utils";
import { useAuth } from "@/src/features/auth/auth-provider";
import { publishChatDmRoomsChanged } from "./chat-service";
import { NewDirectMessageDialog } from "./new-direct-message-dialog";
import type { DirectMessageRoom } from "./types";
import { useChatUserNotifications } from "./use-chat-websocket";
import { useDirectMessageRooms } from "./use-direct-message-rooms";

function roomDisplayName(
  room: DirectMessageRoom,
  t: ReturnType<typeof useI18n>["t"],
): string {
  if (room.isSelfChat) return t("chat.dm.selfChatTitle");
  return room.peerAccount?.displayName || room.peerAccount?.email || t("chat.dm.unknownUser");
}

export function DirectMessageSidebarSection({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const { t } = useI18n();
  const { accessToken, profile } = useAuth();
  const { rooms, totalUnread, loading, error, reload } =
    useDirectMessageRooms();
  const [expanded, setExpanded] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);

  useChatUserNotifications({
    accessToken,
    enabled: Boolean(accessToken && profile?.accountId),
    onNotification: () => {
      publishChatDmRoomsChanged();
    },
  });

  const isChatPath = pathname === "/chat" || pathname.startsWith("/chat/");

  if (collapsed) {
    return (
      <>
        <div className="mt-2 pt-2 border-t border-default lg:border-t-0 lg:pt-0">
          <Tooltip>
            <TooltipTrigger asChild>
              <Link
                href="/chat"
                onClick={onNavigate}
                aria-current={isChatPath ? "page" : undefined}
                aria-label={t("chat.dm.sectionTitle")}
                className={cn(
                  "focus-ring relative flex min-h-10 items-center justify-center rounded-control text-secondary transition-colors hover:bg-subtle hover:text-primary",
                  isChatPath && "bg-brand-soft text-brand-strong",
                )}
              >
                <MessageSquare className="size-[18px] shrink-0" aria-hidden="true" />
                {totalUnread > 0 ? (
                  <span
                    aria-hidden="true"
                    className="absolute right-2 top-2 size-2 rounded-full bg-brand ring-2 ring-surface"
                  />
                ) : null}
              </Link>
            </TooltipTrigger>
            <TooltipContent side="right">
              {totalUnread > 0
                ? `${t("chat.dm.sectionTitle")} (${totalUnread})`
                : t("chat.dm.sectionTitle")}
            </TooltipContent>
          </Tooltip>
        </div>
        <NewDirectMessageDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          onRoomOpened={onNavigate}
        />
      </>
    );
  }

  return (
    <>
      <div className="mt-2 border-t border-default pt-2">
        <div className="flex items-center justify-between gap-1 px-1">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            aria-label={t("chat.dm.toggleList")}
            className="focus-ring flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-control px-2 text-sm font-semibold text-primary transition-colors hover:bg-subtle"
          >
            <MessageSquare
              className="size-[18px] shrink-0 text-brand"
              aria-hidden="true"
            />
            <span className="truncate">{t("chat.dm.sectionTitle")}</span>
            {rooms.length > 0 ? (
              <span className="rounded-full border border-default bg-subtle px-1.5 py-0.5 text-[10px] font-bold leading-none text-secondary">
                {rooms.length}
              </span>
            ) : null}
          </button>

          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={() => setDialogOpen(true)}
              title={t("chat.dm.newAction")}
              aria-label={t("chat.dm.newAction")}
              className="focus-ring grid size-7 place-items-center rounded-control text-secondary transition-colors hover:bg-subtle hover:text-primary"
            >
              <Plus className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              aria-expanded={expanded}
              aria-label={t("chat.dm.toggleList")}
              className="focus-ring grid size-7 place-items-center rounded-control text-secondary transition-colors hover:bg-subtle hover:text-primary"
            >
              {expanded ? (
                <ChevronDown className="size-4" aria-hidden="true" />
              ) : (
                <ChevronRight className="size-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {expanded ? (
          <div className="mt-0.5">
            <p className="px-3 pb-1 text-[11px] leading-tight text-secondary">
              {t("chat.dm.scopeSubtitle")}
            </p>

            {loading ? (
              <div className="space-y-1.5 px-2 py-1">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
              </div>
            ) : error ? (
              <div role="alert" className="px-3 py-2 text-xs text-danger">
                <p>{t("chat.dm.loadError")}</p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-1.5"
                  onClick={() => void reload()}
                >
                  {t("chat.dm.retry")}
                </Button>
              </div>
            ) : rooms.length === 0 ? (
              <div className="px-3 py-2 text-xs text-secondary">
                <p>{t("chat.dm.emptyList")}</p>
                <button
                  type="button"
                  onClick={() => setDialogOpen(true)}
                  className="focus-ring mt-1 font-semibold text-brand hover:underline"
                >
                  {t("chat.dm.newAction")}
                </button>
              </div>
            ) : (
              <div className="space-y-0.5 px-1">
                {rooms.map((room) => {
                  const href = `/chat/${encodeURIComponent(room.roomId)}`;
                  const active = pathname === href || pathname === `/chat/${room.roomId}`;
                  const label = roomDisplayName(room, t);
                  const unread = Math.max(0, room.unreadCount ?? 0);

                  return (
                    <Link
                      key={room.roomId}
                      href={href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "focus-ring flex min-h-9 items-center justify-between gap-2 rounded-control px-2.5 py-1.5 text-sm transition-colors",
                        active
                          ? "border-l-2 border-brand bg-brand-soft font-semibold text-brand-strong"
                          : "text-secondary hover:bg-subtle hover:text-primary",
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        {room.isSelfChat ? (
                          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-strong">
                            <Bookmark className="size-3.5" aria-hidden="true" />
                          </span>
                        ) : (
                          <Avatar
                            name={label}
                            avatarUrl={room.peerAccount?.avatarUrl}
                            className="size-6 text-[11px]"
                          />
                        )}
                        <span className="truncate">{label}</span>
                      </span>

                      {unread > 0 ? (
                        <span
                          aria-label={`${unread} ${t("chat.dm.unreadLabel")}`}
                          className="shrink-0 rounded-full bg-brand px-1.5 py-0.5 text-[10px] font-bold leading-none text-on-brand"
                        >
                          {unread > 99 ? "99+" : unread}
                        </span>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}
      </div>

      <NewDirectMessageDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onRoomOpened={onNavigate}
      />
    </>
  );
}
