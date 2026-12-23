"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Archive,
  Bell,
  BellOff,
  Bookmark,
  Eye,
  EyeOff,
  Hash,
  Link2,
  Lock,
  LogOut,
  MessageSquare,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Search,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { useToast } from "@/src/components/providers/toast-provider";
import { Avatar } from "@/src/components/ui/avatar";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/src/components/ui/dropdown-menu";
import { EmptyState } from "@/src/components/ui/empty-state";
import { Skeleton } from "@/src/components/ui/skeleton";
import { useAuth } from "@/src/features/auth/auth-provider";
import { CreateChannelDialog } from "@/src/features/channels/channel-dialogs";
import {
  channelApi,
  channelErrorMessage,
} from "@/src/features/channels/channel-service";
import type { CreateChannelInput } from "@/src/features/channels/types";
import { cn } from "@/src/lib/utils";
import { chatAttachmentApi } from "./chat-attachment-service";
import { chatApi, publishChatDmRoomsChanged } from "./chat-service";
import {
  groupChatApi,
  publishChatGroupsChanged,
} from "./group-chat-service";
import { CreateGroupDialog } from "./create-group-dialog";
import { GroupAvatar } from "./group-avatar";
import { NewDirectMessageDialog } from "./new-direct-message-dialog";
import {
  useGlobalChatHub,
  type GlobalChatItemKind,
  type UnifiedGlobalChatItem,
} from "./use-global-chat-hub";

type FilterTab = "all" | GlobalChatItemKind | "archived";

function parseInitialTab(rawTab: string | null): FilterTab {
  if (
    rawTab === "dm" ||
    rawTab === "group" ||
    rawTab === "channel" ||
    rawTab === "archived"
  ) {
    return rawTab;
  }
  return "all";
}

function formatConversationTime(
  iso: string | null | undefined,
  locale: "en" | "vi",
  t: ReturnType<typeof useI18n>["t"],
): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dateStart = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  );
  const diffDays = Math.round(
    (todayStart.getTime() - dateStart.getTime()) / (24 * 60 * 60 * 1000),
  );

  if (diffDays === 0) {
    return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  }
  if (diffDays === 1) {
    return t("chat.message.yesterday");
  }
  if (date.getFullYear() === now.getFullYear()) {
    return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", {
      day: "2-digit",
      month: "2-digit",
    }).format(date);
  }
  return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  }).format(date);
}

function formatPreviewLine(
  item: UnifiedGlobalChatItem,
  currentAccountId: string | null,
  t: ReturnType<typeof useI18n>["t"],
): { text: string; muted: boolean } {
  const activity = item.lastActivity;
  if (!activity) {
    return {
      text:
        item.kind === "channel"
          ? t("chat.hub.noPostsYet")
          : t("chat.hub.noMessagesYet"),
      muted: true,
    };
  }

  if (activity.kind === "REVOKED") {
    return { text: t("chat.hub.revokedMessage"), muted: true };
  }

  if (activity.kind === "DELETED") {
    return { text: t("chat.hub.deletedPost"), muted: true };
  }

  const body =
    activity.previewText?.trim() ||
    (activity.kind === "SHARED_POST"
      ? t("chat.hub.sharedPost")
      : activity.kind === "GIF"
        ? t("chat.gif.fallbackLabel")
        : "");
  if (!body) {
    return {
      text:
        item.kind === "channel"
          ? t("chat.hub.noPostsYet")
          : t("chat.hub.noMessagesYet"),
      muted: true,
    };
  }

  const isOwn =
    Boolean(currentAccountId) && activity.senderAccountId === currentAccountId;
  if (isOwn && !item.isSelfChat) {
    return { text: `${t("chat.hub.youPrefix")}: ${body}`, muted: false };
  }
  if (item.kind !== "dm" && activity.senderDisplayName) {
    return { text: `${activity.senderDisplayName}: ${body}`, muted: false };
  }
  return { text: body, muted: false };
}

function ConversationAvatar({ item }: { item: UnifiedGlobalChatItem }) {
  if (item.kind === "dm") {
    if (item.isSelfChat) {
      return (
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-strong">
          <Bookmark className="size-5" aria-hidden="true" />
        </span>
      );
    }
    return (
      <Avatar
        name={item.name}
        avatarUrl={item.avatarUrl}
        className="size-11 shrink-0 text-sm"
      />
    );
  }

  if (item.kind === "group") {
    return (
      <GroupAvatar
        name={item.name}
        avatarUrl={item.avatarUrl}
        archived={item.archived}
        sizeClass="size-11"
        iconClass="size-5"
        roundedClass="rounded-full"
      />
    );
  }

  return (
    <span
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-card",
        item.archived
          ? "bg-subtle text-secondary"
          : "bg-brand-soft text-brand-strong",
      )}
    >
      {item.archived ? (
        <Lock className="size-5" aria-hidden="true" />
      ) : (
        <Hash className="size-5" aria-hidden="true" />
      )}
    </span>
  );
}

function ConversationRow({
  item,
  currentAccountId,
  locale,
  t,
  onToggleMute,
  onCopyGroupLink,
  onLeaveGroup,
}: {
  item: UnifiedGlobalChatItem;
  currentAccountId: string | null;
  locale: "en" | "vi";
  t: ReturnType<typeof useI18n>["t"];
  onToggleMute: (item: UnifiedGlobalChatItem) => Promise<void>;
  onCopyGroupLink: (item: UnifiedGlobalChatItem) => Promise<void>;
  onLeaveGroup: (item: UnifiedGlobalChatItem) => Promise<void>;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const hasUnread = item.unreadCount > 0;
  const previewLine = formatPreviewLine(item, currentAccountId, t);
  const displayTime = formatConversationTime(
    item.lastActivity?.occurredAt ?? item.updatedAt,
    locale,
    t,
  );

  const typeLabel =
    item.kind === "channel"
      ? t("chat.hub.typeChannel")
      : item.kind === "group"
        ? t("chat.hub.typeGroup")
        : item.isSelfChat
          ? t("chat.hub.typeSelf")
          : null;

  const canMute =
    !item.archived &&
    ((item.kind === "dm" && !item.isSelfChat) ||
      item.kind === "group" ||
      item.kind === "channel");
  const canCopyLink = item.kind === "group";
  const canLeaveGroup = item.kind === "group" && !item.archived;
  const hasQuickActions = canMute || canCopyLink || canLeaveGroup;

  return (
    <div
      onContextMenu={(event) => {
        if (!hasQuickActions) return;
        event.preventDefault();
        setMenuOpen(true);
      }}
      className={cn(
        "group/row relative flex min-h-16 items-center border-b border-default/60 transition-colors hover:bg-subtle",
        hasUnread && "bg-brand-soft/25 hover:bg-brand-soft/45",
      )}
    >
      <Link
        href={item.href}
        className="focus-ring flex min-w-0 flex-1 items-center gap-3.5 px-4 py-3 sm:px-5"
      >
        <ConversationAvatar item={item} />

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "min-w-0 truncate text-sm text-primary",
                hasUnread ? "font-bold" : "font-semibold",
              )}
            >
              {item.kind === "channel" ? `#${item.name}` : item.name}
            </span>
            {typeLabel ? (
              <Badge
                tone={item.kind === "channel" ? "brand" : "neutral"}
                className="min-h-5 shrink-0 whitespace-nowrap px-1.5 py-0 text-[10px]"
              >
                {typeLabel}
              </Badge>
            ) : null}
            {item.archived ? (
              <Badge
                tone="warning"
                className="min-h-5 shrink-0 whitespace-nowrap px-1.5 py-0 text-[10px]"
              >
                {t("chat.hub.archivedBadge")}
              </Badge>
            ) : null}
            {item.muted ? (
              <span
                title={t("chat.ops.mutedBadge")}
                aria-label={t("chat.ops.mutedBadge")}
                className="inline-flex shrink-0 items-center text-secondary"
              >
                <BellOff className="size-3.5" aria-hidden="true" />
              </span>
            ) : null}
          </div>

          <p
            className={cn(
              "mt-0.5 truncate text-xs",
              previewLine.muted
                ? "text-secondary italic"
                : hasUnread
                  ? "font-semibold text-primary"
                  : "text-secondary",
            )}
          >
            {previewLine.text}
          </p>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1.5">
          {displayTime ? (
            <time
              dateTime={item.lastActivity?.occurredAt ?? item.updatedAt}
              className={cn(
                "whitespace-nowrap text-[11px] tabular-nums",
                hasUnread
                  ? "font-semibold text-brand-strong"
                  : "text-secondary",
              )}
            >
              {displayTime}
            </time>
          ) : null}

          {hasUnread ? (
            <span
              aria-label={`${item.unreadCount} ${t("chat.dm.unreadLabel")}`}
              className="min-w-[1.25rem] rounded-full bg-brand px-1.5 py-0.5 text-center text-[11px] font-bold leading-none text-on-brand"
            >
              {item.unreadCount > 99 ? "99+" : item.unreadCount}
            </span>
          ) : (
            <span className="h-4" aria-hidden="true" />
          )}
        </div>
      </Link>

      {hasQuickActions ? (
        <div className="shrink-0 pr-2 sm:pr-3">
          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                disabled={busy}
                aria-label={t("chat.ops.quickActions")}
                title={t("chat.ops.quickActions")}
                className={cn(
                  "focus-ring grid size-8 place-items-center rounded-full text-secondary transition-opacity hover:bg-surface hover:text-primary focus-visible:opacity-100",
                  menuOpen
                    ? "opacity-100 bg-surface text-primary"
                    : "opacity-0 group-hover/row:opacity-100",
                )}
              >
                <MoreHorizontal className="size-4" aria-hidden="true" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-48">
              {canMute ? (
                <DropdownMenuItem
                  onSelect={() => {
                    setBusy(true);
                    void onToggleMute(item).finally(() => setBusy(false));
                  }}
                >
                  {item.muted ? (
                    <Bell className="size-4 text-brand" aria-hidden="true" />
                  ) : (
                    <BellOff
                      className="size-4 text-secondary"
                      aria-hidden="true"
                    />
                  )}
                  <span>
                    {item.muted
                      ? t("chat.ops.unmuteRoom")
                      : t("chat.ops.muteRoom")}
                  </span>
                </DropdownMenuItem>
              ) : null}
              {canCopyLink ? (
                <DropdownMenuItem onSelect={() => void onCopyGroupLink(item)}>
                  <Link2
                    className="size-4 text-secondary"
                    aria-hidden="true"
                  />
                  <span>{t("chat.ops.copyGroupLink")}</span>
                </DropdownMenuItem>
              ) : null}
              {canLeaveGroup ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() => {
                      setBusy(true);
                      void onLeaveGroup(item).finally(() => setBusy(false));
                    }}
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
      ) : null}
    </div>
  );
}

export function GlobalChatHub() {
  const { locale, t } = useI18n();
  const { toast } = useToast();
  const { profile } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [tabOverride, setTabOverride] = useState<FilterTab | null>(null);
  const activeTab = tabOverride ?? parseInitialTab(searchParams.get("tab"));

  const [searchQuery, setSearchQuery] = useState("");

  const [dmDialogOpen, setDmDialogOpen] = useState(false);
  const [groupDialogOpen, setGroupDialogOpen] = useState(false);
  const [channelDialogOpen, setChannelDialogOpen] = useState(false);
  const [channelBusy, setChannelBusy] = useState(false);
  const [channelError, setChannelError] = useState<string | null>(null);
  const [openingSelf, setOpeningSelf] = useState(false);
  const [selfError, setSelfError] = useState<string | null>(null);
  const [presenceHidden, setPresenceHidden] = useState<boolean | null>(null);
  const [presenceToggleBusy, setPresenceToggleBusy] = useState(false);

  useEffect(() => {
    if (!profile?.accountId) {
      return;
    }
    let cancelled = false;
    void chatApi
      .getMyPresenceSettings()
      .then((settings) => {
        if (!cancelled) {
          setPresenceHidden(settings.hidden);
        }
      })
      .catch(() => {
        // Keep button hidden if presence settings endpoint is unreachable
      });
    return () => {
      cancelled = true;
    };
  }, [profile?.accountId]);

  async function handleTogglePresencePrivacy() {
    if (presenceHidden === null || presenceToggleBusy) {
      return;
    }
    setPresenceToggleBusy(true);
    try {
      const updated = await chatApi.updateMyPresenceSettings(!presenceHidden);
      setPresenceHidden(updated.hidden);
    } catch {
      // Ignore transient toggle failure
    } finally {
      setPresenceToggleBusy(false);
    }
  }

  const { activeItems, archivedItems, loading, hasError, reload } =
    useGlobalChatHub();

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const strippedQuery = normalizedQuery.startsWith("#")
    ? normalizedQuery.slice(1).trim()
    : normalizedQuery;

  const matchesSearch = useMemo(() => {
    return (item: UnifiedGlobalChatItem) => {
      if (!normalizedQuery) {
        return true;
      }
      if (item.searchText.includes(normalizedQuery)) {
        return true;
      }
      if (strippedQuery && item.searchText.includes(strippedQuery)) {
        return true;
      }
      const previewText =
        item.lastActivity?.previewText?.toLowerCase() ?? "";
      return Boolean(strippedQuery && previewText.includes(strippedQuery));
    };
  }, [normalizedQuery, strippedQuery]);

  const displayedItems = useMemo(() => {
    if (activeTab === "archived") {
      return archivedItems.filter(matchesSearch);
    }
    return activeItems.filter(
      (item) =>
        (activeTab === "all" || item.kind === activeTab) && matchesSearch(item),
    );
  }, [activeItems, archivedItems, activeTab, matchesSearch]);

  const tabStats = useMemo(() => {
    const compute = (kind: "all" | GlobalChatItemKind) => {
      const subset =
        kind === "all"
          ? activeItems
          : activeItems.filter((item) => item.kind === kind);
      return {
        count: subset.length,
        unread: subset.reduce((sum, item) => sum + item.unreadCount, 0),
      };
    };
    return {
      all: compute("all"),
      dm: compute("dm"),
      group: compute("group"),
      channel: compute("channel"),
    };
  }, [activeItems]);

  async function handleOpenSelfChat() {
    setOpeningSelf(true);
    setSelfError(null);
    try {
      const room = await chatApi.openOrCreateDirectMessage(null);
      publishChatDmRoomsChanged();
      router.push(`/chat/${encodeURIComponent(room.roomId)}`);
    } catch (err) {
      setSelfError(
        err instanceof Error ? err.message : t("chat.newDm.openError"),
      );
    } finally {
      setOpeningSelf(false);
    }
  }

  async function handleCreateGlobalChannel(input: CreateChannelInput) {
    setChannelBusy(true);
    setChannelError(null);
    try {
      const created = await channelApi.createChannel("global", null, input);
      setChannelDialogOpen(false);
      router.push(`/channels/${encodeURIComponent(created.roomId)}`);
    } catch (err) {
      setChannelError(channelErrorMessage(err, t));
    } finally {
      setChannelBusy(false);
    }
  }

  async function handleQuickToggleMute(item: UnifiedGlobalChatItem) {
    try {
      const updated = await chatAttachmentApi.setRoomMute(
        item.id,
        !item.muted,
      );
      if (item.kind === "dm") {
        publishChatDmRoomsChanged();
      } else {
        publishChatGroupsChanged();
      }
      reload();
      toast({
        title: updated.muted
          ? item.kind === "dm"
            ? t("chat.ops.mutedDmNotice")
            : t("chat.ops.mutedNotice")
          : item.kind === "dm"
            ? t("chat.ops.unmutedDmNotice")
            : t("chat.ops.unmutedNotice"),
      });
    } catch (err) {
      toast({
        tone: "danger",
        title: err instanceof Error ? err.message : t("chat.ops.muteError"),
      });
    }
  }

  async function handleQuickCopyGroupLink(item: UnifiedGlobalChatItem) {
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}${item.href}`
        : item.href;
    try {
      await navigator.clipboard?.writeText(url);
      toast({ title: t("chat.ops.groupLinkCopied") });
    } catch {
      toast({ tone: "danger", title: t("chat.ops.muteError") });
    }
  }

  async function handleQuickLeaveGroup(item: UnifiedGlobalChatItem) {
    try {
      await groupChatApi.leaveGroup(null, item.id);
      publishChatGroupsChanged();
      reload();
      toast({ title: t("chat.ops.leaveGroupSuccess") });
    } catch {
      toast({
        title: t("chat.ops.leaveGroupOpenHint"),
      });
      router.push(item.href);
    }
  }

  const tabs: Array<{ key: "all" | GlobalChatItemKind; label: string }> = [
    { key: "all", label: t("chat.hub.filterAll") },
    { key: "dm", label: t("chat.hub.filterDm") },
    { key: "group", label: t("chat.hub.filterGroup") },
    { key: "channel", label: t("chat.hub.filterChannel") },
  ];

  const totalConversations = activeItems.length + archivedItems.length;
  const visibleCount = displayedItems.length;

  return (
    <section
      aria-label={t("chat.hub.title")}
      className="flex h-full min-h-0 w-full flex-col bg-surface"
    >
      <div className="flex h-full min-h-0 w-full flex-col bg-surface">
        <header className="shrink-0 border-b border-default bg-surface px-4 py-3.5 sm:px-5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold text-primary">
                {t("chat.hub.title")}
              </h1>
              <p className="mt-0.5 truncate text-xs text-secondary">
                {t("chat.hub.subtitle")}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {presenceHidden !== null ? (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={presenceToggleBusy}
                  onClick={() => void handleTogglePresencePrivacy()}
                  title={
                    presenceHidden
                      ? t("chat.presence.hiddenTooltip")
                      : t("chat.presence.visibleTooltip")
                  }
                  aria-label={
                    presenceHidden
                      ? t("chat.presence.showStatus")
                      : t("chat.presence.hideStatus")
                  }
                >
                  {presenceHidden ? (
                    <EyeOff className="size-4 text-secondary" aria-hidden="true" />
                  ) : (
                    <Eye className="size-4 text-success" aria-hidden="true" />
                  )}
                  <span className="hidden md:inline">
                    {presenceHidden
                      ? t("chat.presence.showStatus")
                      : t("chat.presence.hideStatus")}
                  </span>
                </Button>
              ) : null}

              <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  size="sm"
                  aria-label={t("chat.hub.createMenu")}
                >
                  <Plus className="size-4" aria-hidden="true" />
                  <span className="hidden sm:inline">
                    {t("chat.hub.createMenu")}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuItem onClick={() => setDmDialogOpen(true)}>
                  <UserPlus className="size-4" aria-hidden="true" />
                  <span>{t("chat.hub.createDm")}</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={openingSelf}
                  onClick={() => void handleOpenSelfChat()}
                >
                  <Bookmark className="size-4" aria-hidden="true" />
                  <span>{t("chat.hub.createSelf")}</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setGroupDialogOpen(true)}>
                  <Users className="size-4" aria-hidden="true" />
                  <span>{t("chat.hub.createGroup")}</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => {
                    setChannelError(null);
                    setChannelDialogOpen(true);
                  }}
                >
                  <Hash className="size-4" aria-hidden="true" />
                  <span>{t("chat.hub.createChannel")}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            </div>
          </div>

          <div className="relative mt-3">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-secondary"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={t("chat.hub.searchPlaceholder")}
              aria-label={t("chat.hub.searchLabel")}
              className="focus-ring h-10 w-full rounded-control border border-default bg-subtle pl-9 pr-9 text-sm text-primary placeholder:text-secondary"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label={t("chat.hub.clearSearch")}
                className="focus-ring absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-control text-secondary hover:bg-surface hover:text-primary"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div
            role="tablist"
            aria-label={t("chat.hub.title")}
            className="mt-3 flex flex-wrap items-center gap-2"
          >
            {tabs.map((tab) => {
              const selected = activeTab === tab.key;
              const stats = tabStats[tab.key];
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setTabOverride(tab.key)}
                  className={cn(
                    "focus-ring inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                    selected
                      ? "bg-brand-soft text-brand-strong"
                      : "bg-subtle text-secondary hover:text-primary",
                  )}
                >
                  <span>{tab.label}</span>
                  {stats.unread > 0 ? (
                    <span className="rounded-full bg-brand px-1.5 py-0.5 text-[10px] font-bold leading-none text-on-brand">
                      {stats.unread > 99 ? "99+" : stats.unread}
                    </span>
                  ) : stats.count > 0 ? (
                    <span className="text-[11px] font-medium opacity-75">
                      {stats.count}
                    </span>
                  ) : null}
                </button>
              );
            })}

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "archived"}
              onClick={() => setTabOverride("archived")}
              className={cn(
                "focus-ring ml-auto inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                activeTab === "archived"
                  ? "bg-brand-soft text-brand-strong"
                  : "bg-subtle text-secondary hover:text-primary",
              )}
            >
              <Archive className="size-3.5" aria-hidden="true" />
              <span>{t("chat.hub.archivedHeading")}</span>
              {archivedItems.length > 0 ? (
                <span className="text-[11px] font-medium opacity-75">
                  {archivedItems.length}
                </span>
              ) : null}
            </button>
          </div>
        </header>

        {selfError ? (
          <div
            role="alert"
            className="border-b border-default bg-danger-soft px-4 py-2 text-xs font-medium text-danger-strong sm:px-5"
          >
            {selfError}
          </div>
        ) : null}

        {hasError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-default bg-warning-soft px-4 py-2 text-xs font-medium text-warning-strong sm:px-5"
          >
            <span>{t("chat.hub.loadError")}</span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={reload}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              <span>{t("chat.dm.retry")}</span>
            </Button>
          </div>
        ) : null}

        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="divide-y divide-default/60">
              {Array.from({ length: 6 }).map((_, index) => (
                <div
                  key={index}
                  className="flex items-center gap-3.5 px-4 py-3 sm:px-5"
                >
                  <Skeleton className="size-11 shrink-0 rounded-full" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <Skeleton className="h-4 w-44" />
                    <Skeleton className="h-3.5 w-64 max-w-full" />
                  </div>
                  <Skeleton className="h-3.5 w-10 shrink-0" />
                </div>
              ))}
            </div>
          ) : totalConversations === 0 ? (
            <div className="flex h-full items-center justify-center p-6">
              <div className="w-full max-w-md space-y-4 text-center">
                <EmptyState
                  icon={MessageSquare}
                  title={t("chat.hub.emptyTitle")}
                  description={t("chat.hub.emptyDescription")}
                />
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button onClick={() => setDmDialogOpen(true)}>
                    <UserPlus className="size-4" aria-hidden="true" />
                    <span>{t("chat.hub.createDm")}</span>
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => setGroupDialogOpen(true)}
                  >
                    <Users className="size-4" aria-hidden="true" />
                    <span>{t("chat.hub.createGroup")}</span>
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setChannelError(null);
                      setChannelDialogOpen(true);
                    }}
                  >
                    <Hash className="size-4" aria-hidden="true" />
                    <span>{t("chat.hub.createChannel")}</span>
                  </Button>
                </div>
              </div>
            </div>
          ) : visibleCount === 0 ? (
            <div className="flex h-full items-center justify-center p-6">
              <div className="w-full max-w-md space-y-4 text-center">
                <EmptyState
                  icon={Search}
                  title={t("chat.hub.noResultsTitle")}
                  description={t("chat.hub.noResultsDescription")}
                />
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSearchQuery("");
                    setTabOverride("all");
                  }}
                >
                  {t("chat.hub.resetFilters")}
                </Button>
              </div>
            </div>
          ) : (
            <div>
              {displayedItems.map((item) => (
                <ConversationRow
                  key={`${item.archived ? "archived" : "active"}:${item.kind}:${item.id}`}
                  item={item}
                  currentAccountId={profile?.accountId ?? null}
                  locale={locale}
                  t={t}
                  onToggleMute={handleQuickToggleMute}
                  onCopyGroupLink={handleQuickCopyGroupLink}
                  onLeaveGroup={handleQuickLeaveGroup}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <NewDirectMessageDialog
        open={dmDialogOpen}
        onOpenChange={setDmDialogOpen}
      />

      <CreateGroupDialog
        open={groupDialogOpen}
        projectId={null}
        onOpenChange={setGroupDialogOpen}
      />

      <CreateChannelDialog
        open={channelDialogOpen}
        mode="global"
        availableAccounts={[]}
        callerAccountId={profile?.accountId ?? null}
        submitting={channelBusy}
        error={channelError}
        onOpenChange={setChannelDialogOpen}
        onSubmit={handleCreateGlobalChannel}
      />
    </section>
  );
}
