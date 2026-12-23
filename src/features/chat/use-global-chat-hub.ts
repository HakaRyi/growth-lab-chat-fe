"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { useAuth } from "@/src/features/auth/auth-provider";
import {
  CHAT_CHANNELS_CHANGED_EVENT,
  channelApi,
  notifyChannelsChanged,
} from "@/src/features/channels/channel-service";
import type {
  ChatChannelPage,
  ChatChannelSummary,
} from "@/src/features/channels/types";
import { publishChatDmRoomsChanged } from "./chat-service";
import { publishChatGroupsChanged } from "./group-chat-service";
import type { ChatRoomSummary } from "./group-types";
import type { ChatRoomLastActivity, DirectMessageRoom } from "./types";
import { useChatUserNotifications } from "./use-chat-websocket";
import { useDirectMessageRooms } from "./use-direct-message-rooms";
import { useGroupRooms } from "./use-group-rooms";

export type GlobalChatItemKind = "dm" | "group" | "channel";

export interface UnifiedGlobalChatItem {
  id: string;
  kind: GlobalChatItemKind;
  isSelfChat: boolean;
  name: string;
  searchText: string;
  avatarUrl: string | null;
  href: string;
  unreadCount: number;
  lastSeq: number;
  updatedAt: string;
  archived: boolean;
  defaultChannel: boolean;
  muted: boolean;
  lastActivity: ChatRoomLastActivity | null;
}

function parseIsoMs(iso: string | null | undefined): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function sumUnread(counts: Array<{ unreadCount?: number | null }>): number {
  return counts.reduce((sum, item) => sum + Math.max(0, item.unreadCount ?? 0), 0);
}

async function fetchGlobalChannelPages(
  includeArchived: boolean,
): Promise<[ChatChannelPage, ChatChannelPage | null]> {
  if (includeArchived) {
    const [activePage, archivedPage] = await Promise.all([
      channelApi.listChannels("global", null, false, 0, 50),
      channelApi.listChannels("global", null, true, 0, 50),
    ]);
    return [activePage, archivedPage];
  }
  const activePage = await channelApi.listChannels("global", null, false, 0, 50);
  return [activePage, null];
}

function useGlobalChannelLists(includeArchived: boolean) {
  const { accessToken } = useAuth();
  const [activeChannels, setActiveChannels] = useState<ChatChannelSummary[]>([]);
  const [archivedChannels, setArchivedChannels] = useState<ChatChannelSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const loadChannels = useCallback(
    async (silent = false) => {
      if (!accessToken) {
        return;
      }
      if (!silent) {
        setLoading(true);
      }
      try {
        const [activePage, archivedPage] =
          await fetchGlobalChannelPages(includeArchived);
        setActiveChannels(Array.isArray(activePage?.items) ? activePage.items : []);
        setArchivedChannels(
          archivedPage && Array.isArray(archivedPage.items) ? archivedPage.items : [],
        );
        setError(null);
      } catch (err) {
        if (!silent) {
          setError(err);
        }
      } finally {
        setLoading(false);
      }
    },
    [accessToken, includeArchived],
  );

  useEffect(() => {
    if (!accessToken) {
      return;
    }
    let cancelled = false;
    void fetchGlobalChannelPages(includeArchived)
      .then(([activePage, archivedPage]) => {
        if (cancelled) return;
        setActiveChannels(Array.isArray(activePage?.items) ? activePage.items : []);
        setArchivedChannels(
          archivedPage && Array.isArray(archivedPage.items) ? archivedPage.items : [],
        );
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [accessToken, includeArchived]);

  useEffect(() => {
    if (!accessToken) return;
    const handleRefresh = () => {
      void loadChannels(true);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void loadChannels(true);
      }
    };
    window.addEventListener(CHAT_CHANNELS_CHANGED_EVENT, handleRefresh);
    window.addEventListener("focus", handleRefresh);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener(CHAT_CHANNELS_CHANGED_EVENT, handleRefresh);
      window.removeEventListener("focus", handleRefresh);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [accessToken, loadChannels]);

  return {
    activeChannels: accessToken ? activeChannels : [],
    archivedChannels: accessToken ? archivedChannels : [],
    loading: accessToken ? loading : false,
    error: accessToken ? error : null,
    reload: () => loadChannels(false),
  };
}

export function useGlobalChatUnreadSummary() {
  const { accessToken, profile } = useAuth();
  const dm = useDirectMessageRooms();
  const groups = useGroupRooms(null, false);
  const channels = useGlobalChannelLists(false);

  useChatUserNotifications({
    accessToken,
    enabled: Boolean(accessToken && profile?.accountId),
    onNotification: () => {
      publishChatDmRoomsChanged();
      publishChatGroupsChanged();
      notifyChannelsChanged();
    },
  });

  const totalUnread = useMemo(
    () =>
      sumUnread(dm.rooms) +
      sumUnread(groups.rooms) +
      sumUnread(channels.activeChannels),
    [dm.rooms, groups.rooms, channels.activeChannels],
  );

  return { totalUnread };
}

function mapDirectMessageItem(
  room: DirectMessageRoom,
  t: ReturnType<typeof useI18n>["t"],
): UnifiedGlobalChatItem {
  const name = room.isSelfChat
    ? t("chat.dm.selfChatTitle")
    : room.peerAccount?.displayName ||
      room.peerAccount?.email ||
      t("chat.dm.unknownUser");
  const email = room.peerAccount?.email ?? "";
  return {
    id: room.roomId,
    kind: "dm",
    isSelfChat: Boolean(room.isSelfChat),
    name,
    searchText: `${name} ${email}`.toLowerCase(),
    avatarUrl: room.peerAccount?.avatarUrl ?? null,
    href: `/chat/${encodeURIComponent(room.roomId)}`,
    unreadCount: Math.max(0, room.unreadCount ?? 0),
    lastSeq: room.lastSeq ?? 0,
    updatedAt: room.updatedAt,
    archived: false,
    defaultChannel: false,
    muted: Boolean(room.muted),
    lastActivity: room.lastActivity ?? null,
  };
}

function mapGroupItem(
  room: ChatRoomSummary,
  archivedOverride: boolean,
): UnifiedGlobalChatItem {
  return {
    id: room.roomId,
    kind: "group",
    isSelfChat: false,
    name: room.name,
    searchText: room.name.toLowerCase(),
    avatarUrl: room.avatarUrl ?? null,
    href: `/chat/groups/${encodeURIComponent(room.roomId)}`,
    unreadCount: Math.max(0, room.unreadCount ?? 0),
    lastSeq: room.lastSeq ?? 0,
    updatedAt: room.updatedAt,
    archived: archivedOverride || Boolean(room.archived),
    defaultChannel: false,
    muted: Boolean(room.muted),
    lastActivity: room.lastActivity ?? null,
  };
}

function mapChannelItem(
  channel: ChatChannelSummary,
  archivedOverride: boolean,
): UnifiedGlobalChatItem {
  return {
    id: channel.roomId,
    kind: "channel",
    isSelfChat: false,
    name: channel.name,
    searchText: `#${channel.name} ${channel.name}`.toLowerCase(),
    avatarUrl: null,
    href: `/channels/${encodeURIComponent(channel.roomId)}`,
    unreadCount: Math.max(0, channel.unreadCount ?? 0),
    lastSeq: channel.lastSeq ?? 0,
    updatedAt: channel.updatedAt,
    archived: archivedOverride || Boolean(channel.archived),
    defaultChannel: Boolean(channel.defaultChannel),
    muted: Boolean(channel.muted),
    lastActivity: channel.lastActivity ?? null,
  };
}

function sortByLatest(items: UnifiedGlobalChatItem[]): UnifiedGlobalChatItem[] {
  return [...items].sort((a, b) => {
    const timeA = Math.max(
      parseIsoMs(a.lastActivity?.occurredAt),
      parseIsoMs(a.updatedAt),
    );
    const timeB = Math.max(
      parseIsoMs(b.lastActivity?.occurredAt),
      parseIsoMs(b.updatedAt),
    );
    if (timeB !== timeA) return timeB - timeA;
    if (b.unreadCount !== a.unreadCount) return b.unreadCount - a.unreadCount;
    return a.name.localeCompare(b.name);
  });
}

export function useGlobalChatHub() {
  const { t } = useI18n();
  const dm = useDirectMessageRooms();
  const activeGroups = useGroupRooms(null, false);
  const archivedGroups = useGroupRooms(null, true);
  const channels = useGlobalChannelLists(true);

  const activeItems = useMemo(
    () =>
      sortByLatest([
        ...dm.rooms.map((room) => mapDirectMessageItem(room, t)),
        ...activeGroups.rooms.map((room) => mapGroupItem(room, false)),
        ...channels.activeChannels.map((ch) => mapChannelItem(ch, false)),
      ]),
    [dm.rooms, activeGroups.rooms, channels.activeChannels, t],
  );

  const archivedItems = useMemo(
    () =>
      sortByLatest([
        ...archivedGroups.rooms.map((room) => mapGroupItem(room, true)),
        ...channels.archivedChannels.map((ch) => mapChannelItem(ch, true)),
      ]),
    [archivedGroups.rooms, channels.archivedChannels],
  );

  const loading =
    dm.loading &&
    activeGroups.loading &&
    channels.loading &&
    activeItems.length === 0 &&
    archivedItems.length === 0;

  const hasError = Boolean(
    dm.error || activeGroups.error || archivedGroups.error || channels.error,
  );

  const reload = useCallback(() => {
    void Promise.all([
      dm.reload(),
      activeGroups.reload(),
      archivedGroups.reload(),
      channels.reload(),
    ]);
  }, [dm, activeGroups, archivedGroups, channels]);

  return {
    activeItems,
    archivedItems,
    loading,
    hasError,
    reload,
  };
}
