"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  BellOff,
  ChevronDown,
  ChevronRight,
  Globe2,
  Link2,
  Lock,
  LogOut,
  MoreHorizontal,
  Plus,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { useToast } from "@/src/components/providers/toast-provider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/src/components/ui/dropdown-menu";
import { Skeleton } from "@/src/components/ui/skeleton";
import { cn } from "@/src/lib/utils";
import { chatAttachmentApi } from "./chat-attachment-service";
import { CreateGroupDialog } from "./create-group-dialog";
import { GroupAvatar } from "./group-avatar";
import {
  groupChatApi,
  publishChatGroupsChanged,
} from "./group-chat-service";
import { useGroupRooms } from "./use-group-rooms";

export function ProjectGroupSidebarSection({
  projectId,
  projectName,
  collapsed,
  onNavigate,
}: {
  projectId: string;
  projectName?: string | null;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const { t } = useI18n();
  const { toast } = useToast();
  const { rooms, loading } = useGroupRooms(projectId, false);
  const [openMenuRoomId, setOpenMenuRoomId] = useState<string | null>(null);
  const [busyRoomId, setBusyRoomId] = useState<string | null>(null);

  async function handleToggleMute(roomId: string, currentlyMuted: boolean) {
    setBusyRoomId(roomId);
    try {
      const updated = await chatAttachmentApi.setRoomMute(
        roomId,
        !currentlyMuted,
      );
      publishChatGroupsChanged();
      toast({
        title: updated.muted
          ? t("chat.ops.mutedNotice")
          : t("chat.ops.unmutedNotice"),
      });
    } catch (err) {
      toast({
        tone: "danger",
        title: err instanceof Error ? err.message : t("chat.ops.muteError"),
      });
    } finally {
      setBusyRoomId(null);
    }
  }

  async function handleCopyLink(href: string) {
    const url =
      typeof window !== "undefined" ? `${window.location.origin}${href}` : href;
    try {
      await navigator.clipboard?.writeText(url);
      toast({ title: t("chat.ops.groupLinkCopied") });
    } catch {
      toast({ tone: "danger", title: t("chat.ops.muteError") });
    }
  }

  async function handleLeaveGroup(roomId: string, href: string) {
    setBusyRoomId(roomId);
    try {
      await groupChatApi.leaveGroup(projectId, roomId);
      publishChatGroupsChanged();
      toast({ title: t("chat.ops.leaveGroupSuccess") });
      if (pathname === href) {
        router.push("/chat");
      }
    } catch {
      toast({ title: t("chat.ops.leaveGroupOpenHint") });
      router.push(href);
    } finally {
      setBusyRoomId(null);
    }
  }
  const sortedRooms = useMemo(
    () =>
      [...rooms].sort(
        (a, b) =>
          Number(Boolean(b.defaultChannel)) - Number(Boolean(a.defaultChannel)),
      ),
    [rooms],
  );
  const [open, setOpen] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);

  if (collapsed) {
    return null;
  }

  return (
    <div className="mt-1">
      <div className="flex items-center justify-between px-1 py-1">
        <button
          type="button"
          onClick={() => setOpen((current) => !current)}
          aria-expanded={open}
          className="focus-ring flex flex-1 items-center gap-1 rounded-control px-1 py-0.5 text-left text-[10px] font-bold uppercase tracking-wider text-secondary transition-colors hover:bg-subtle hover:text-primary"
        >
          {open ? (
            <ChevronDown className="size-3 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronRight className="size-3 shrink-0" aria-hidden="true" />
          )}
          <span>{t("chat.group.sidebarTitle")}</span>
        </button>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          aria-label={t("chat.group.createProjectTooltip")}
          title={t("chat.group.createProjectTooltip")}
          className="focus-ring grid size-5 place-items-center rounded text-secondary hover:bg-subtle hover:text-primary"
        >
          <Plus className="size-3.5" aria-hidden="true" />
        </button>
      </div>

      {!open ? null : loading ? (
        <div className="space-y-1 px-2">
          <Skeleton className="h-7 w-full" />
        </div>
      ) : rooms.length === 0 ? (
        <p className="px-2 py-1 text-[11px] text-secondary">
          {t("chat.group.emptyProject")}
        </p>
      ) : (
        <div className="space-y-0.5">
          {sortedRooms.map((room) => {
            const href = `/projects/${encodeURIComponent(projectId)}/chat-groups/${encodeURIComponent(room.roomId)}`;
            const active = pathname === href;
            const isMenuOpen = openMenuRoomId === room.roomId;
            return (
              <div
                key={room.roomId}
                onContextMenu={(event) => {
                  event.preventDefault();
                  setOpenMenuRoomId(room.roomId);
                }}
                className={cn(
                  "group/sidebar-item relative flex min-h-8 items-center rounded-control transition-colors",
                  active
                    ? "bg-brand-soft font-semibold text-brand-strong"
                    : "text-secondary hover:bg-subtle hover:text-primary",
                )}
              >
                <Link
                  href={href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className="focus-ring flex min-h-8 min-w-0 flex-1 items-center gap-2 rounded-control px-2 text-xs"
                >
                  <GroupAvatar
                    name={room.name}
                    avatarUrl={room.avatarUrl}
                    archived={room.archived}
                    sizeClass="size-5"
                    iconClass="size-3"
                    roundedClass="rounded-full"
                  />
                  <span className="min-w-0 flex-1 truncate">{room.name}</span>
                  {room.muted ? (
                    <BellOff
                      className="size-3 shrink-0 text-secondary"
                      aria-label={t("chat.ops.mutedBadge")}
                    />
                  ) : null}
                  {room.defaultChannel ? (
                    <span className="shrink-0 rounded bg-subtle px-1 py-0.5 text-[9px] font-semibold text-secondary">
                      {t("chat.group.defaultBadge")}
                    </span>
                  ) : null}
                  {room.unreadCount > 0 ? (
                    <span className="min-w-[1.125rem] rounded-full bg-brand px-1 text-center text-[10px] font-bold leading-[1.125rem] text-on-brand">
                      {room.unreadCount > 99 ? "99+" : room.unreadCount}
                    </span>
                  ) : null}
                </Link>

                <DropdownMenu
                  open={isMenuOpen}
                  onOpenChange={(nextOpen) =>
                    setOpenMenuRoomId(nextOpen ? room.roomId : null)
                  }
                >
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      disabled={busyRoomId === room.roomId}
                      aria-label={t("chat.ops.quickActions")}
                      title={t("chat.ops.quickActions")}
                      className={cn(
                        "focus-ring mr-1 grid size-6 shrink-0 place-items-center rounded text-secondary transition-opacity hover:bg-surface hover:text-primary focus-visible:opacity-100",
                        isMenuOpen
                          ? "opacity-100 bg-surface text-primary"
                          : "opacity-0 group-hover/sidebar-item:opacity-100",
                      )}
                    >
                      <MoreHorizontal className="size-3.5" aria-hidden="true" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="min-w-48">
                    <DropdownMenuItem
                      onSelect={() =>
                        void handleToggleMute(room.roomId, Boolean(room.muted))
                      }
                    >
                      {room.muted ? (
                        <Bell
                          className="size-4 text-brand"
                          aria-hidden="true"
                        />
                      ) : (
                        <BellOff
                          className="size-4 text-secondary"
                          aria-hidden="true"
                        />
                      )}
                      <span>
                        {room.muted
                          ? t("chat.ops.unmuteRoom")
                          : t("chat.ops.muteRoom")}
                      </span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => void handleCopyLink(href)}
                    >
                      <Link2
                        className="size-4 text-secondary"
                        aria-hidden="true"
                      />
                      <span>{t("chat.ops.copyGroupLink")}</span>
                    </DropdownMenuItem>
                    {!room.defaultChannel ? (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onSelect={() =>
                            void handleLeaveGroup(room.roomId, href)
                          }
                          className="text-danger data-[highlighted]:text-danger"
                        >
                          <LogOut className="size-4" aria-hidden="true" />
                          <span>{t("chat.group.leaveGroupBtn")}</span>
                        </DropdownMenuItem>
                      </>
                    ) : null}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            );
          })}
        </div>
      )}

      <CreateGroupDialog
        open={createOpen}
        projectId={projectId}
        projectName={projectName}
        onOpenChange={setCreateOpen}
        onCreated={onNavigate}
      />
    </div>
  );
}

export function GlobalGroupSidebarSection({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname() ?? "";
  const { t } = useI18n();
  const { rooms, loading } = useGroupRooms(null, false);
  const [open, setOpen] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);

  if (collapsed) {
    return null;
  }

  return (
    <div className="mt-3 px-1">
      <div className="flex items-center justify-between px-2 py-1">
        <button
          type="button"
          onClick={() => setOpen((current) => !current)}
          aria-expanded={open}
          className="focus-ring flex flex-1 items-center gap-1 rounded-control px-1 py-0.5 text-left text-[11px] font-bold uppercase tracking-wider text-secondary transition-colors hover:bg-subtle hover:text-primary"
        >
          {open ? (
            <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>{t("chat.group.globalSidebarTitle")}</span>
        </button>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          aria-label={t("chat.group.createGlobalTooltip")}
          title={t("chat.group.createGlobalTooltip")}
          className="focus-ring grid size-6 place-items-center rounded-control text-secondary hover:bg-subtle hover:text-primary"
        >
          <Plus className="size-3.5" aria-hidden="true" />
        </button>
      </div>

      {!open ? null : loading ? (
        <div className="space-y-1 px-2">
          <Skeleton className="h-7 w-full" />
        </div>
      ) : rooms.length === 0 ? (
        <p className="px-2 py-1 text-[11px] text-secondary">
          {t("chat.group.emptyGlobal")}
        </p>
      ) : (
        <div className="space-y-0.5">
          {rooms.map((room) => {
            const href = `/chat/groups/${encodeURIComponent(room.roomId)}`;
            const active = pathname === href;
            return (
              <Link
                key={room.roomId}
                href={href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "focus-ring flex min-h-8 items-center gap-2 rounded-control px-2 text-xs transition-colors",
                  active
                    ? "bg-brand-soft font-semibold text-brand-strong"
                    : "text-secondary hover:bg-subtle hover:text-primary",
                )}
              >
                {room.archived ? (
                  <Lock className="size-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <Globe2 className="size-3.5 shrink-0" aria-hidden="true" />
                )}
                <span className="min-w-0 flex-1 truncate">{room.name}</span>
                {room.unreadCount > 0 ? (
                  <span className="min-w-[1.125rem] rounded-full bg-brand px-1 text-center text-[10px] font-bold leading-[1.125rem] text-on-brand">
                    {room.unreadCount > 99 ? "99+" : room.unreadCount}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </div>
      )}

      <CreateGroupDialog
        open={createOpen}
        projectId={null}
        onOpenChange={setCreateOpen}
        onCreated={onNavigate}
      />
    </div>
  );
}
