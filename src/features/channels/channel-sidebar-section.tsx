"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { BellOff, ChevronDown, ChevronRight, Hash, Lock, Plus } from "lucide-react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { Skeleton } from "@/src/components/ui/skeleton";
import { useAuth } from "@/src/features/auth/auth-provider";
import { listMemberships } from "@/src/features/memberships/membership-service";
import { cn } from "@/src/lib/utils";
import type { ProjectRole } from "@/src/types/database";
import { CreateChannelDialog, type SelectableAccount } from "./channel-dialogs";
import { canCreateChannel } from "./channel-permissions";
import {
  CHAT_CHANNELS_CHANGED_EVENT,
  channelApi,
  channelErrorMessage,
} from "./channel-service";
import type { ChannelScopeMode, ChatChannelSummary, CreateChannelInput } from "./types";

function sortActiveChannels(items: ChatChannelSummary[]): ChatChannelSummary[] {
  return [...items].sort((a, b) => {
    if (a.defaultChannel !== b.defaultChannel) return a.defaultChannel ? -1 : 1;
    return 0;
  });
}

function useChannelRooms(mode: ChannelScopeMode, projectId: string | null) {
  const { accessToken } = useAuth();
  const [activeChannels, setActiveChannels] = useState<ChatChannelSummary[]>([]);
  const [archivedChannels, setArchivedChannels] = useState<ChatChannelSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    if (!accessToken || (mode === "project" && !projectId)) {
      setActiveChannels([]);
      setArchivedChannels([]);
      setLoading(false);
      return;
    }
    try {
      const [activePage, archivedPage] = await Promise.all([
        channelApi.listChannels(mode, projectId, false, 0, 50),
        channelApi.listChannels(mode, projectId, true, 0, 50),
      ]);
      setActiveChannels(sortActiveChannels(activePage.items));
      setArchivedChannels(archivedPage.items);
    } catch {
      // Sidebar keeps last valid snapshot on transient fetch errors.
    } finally {
      setLoading(false);
    }
  }, [accessToken, mode, projectId]);

  useEffect(() => {
    if (!accessToken || (mode === "project" && !projectId)) {
      return;
    }
    let cancelled = false;
    void Promise.all([
      channelApi.listChannels(mode, projectId, false, 0, 50),
      channelApi.listChannels(mode, projectId, true, 0, 50),
    ])
      .then(([activePage, archivedPage]) => {
        if (cancelled) return;
        setActiveChannels(sortActiveChannels(activePage.items));
        setArchivedChannels(archivedPage.items);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [accessToken, mode, projectId]);

  useEffect(() => {
    const onChanged = () => {
      void reload();
    };
    window.addEventListener(CHAT_CHANNELS_CHANGED_EVENT, onChanged);
    return () => {
      window.removeEventListener(CHAT_CHANNELS_CHANGED_EVENT, onChanged);
    };
  }, [reload]);

  return {
    activeChannels: accessToken && (mode === "global" || projectId) ? activeChannels : [],
    archivedChannels: accessToken && (mode === "global" || projectId) ? archivedChannels : [],
    loading: accessToken && (mode === "global" || projectId) ? loading : false,
  };
}

function ChannelSidebarList({
  mode,
  projectId,
  title,
  emptyLabel,
  createAriaLabel,
  wrapperClassName,
  titleClassName,
  createButtonClassName,
  allowCreate,
  collapsed,
  onNavigate,
}: {
  mode: ChannelScopeMode;
  projectId: string | null;
  title: string;
  emptyLabel: string;
  createAriaLabel: string;
  wrapperClassName: string;
  titleClassName: string;
  createButtonClassName: string;
  allowCreate: boolean;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const { t } = useI18n();
  const { profile } = useAuth();
  const { activeChannels, archivedChannels, loading } = useChannelRooms(mode, projectId);

  const [open, setOpen] = useState(true);
  const [archivedOpen, setArchivedOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [projectAccounts, setProjectAccounts] = useState<SelectableAccount[]>([]);

  useEffect(() => {
    if (!createOpen || mode !== "project" || !projectId) {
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
  }, [createOpen, mode, projectId]);

  if (collapsed) {
    return null;
  }

  const channelHref = (roomId: string) =>
    mode === "project" && projectId
      ? `/projects/${encodeURIComponent(projectId)}/channels/${encodeURIComponent(roomId)}`
      : `/channels/${encodeURIComponent(roomId)}`;

  const handleCreate = async (input: CreateChannelInput) => {
    setCreateBusy(true);
    setCreateError(null);
    try {
      const created = await channelApi.createChannel(mode, projectId, input);
      setCreateOpen(false);
      onNavigate?.();
      router.push(channelHref(created.roomId));
    } catch (error) {
      setCreateError(channelErrorMessage(error, t));
    } finally {
      setCreateBusy(false);
    }
  };

  return (
    <div className={wrapperClassName}>
      <div className="flex items-center justify-between px-1 py-1">
        <button
          type="button"
          onClick={() => setOpen((current) => !current)}
          aria-expanded={open}
          className={cn(
            "focus-ring flex flex-1 items-center gap-1 rounded-control px-1 py-0.5 text-left transition-colors hover:bg-subtle hover:text-primary",
            titleClassName,
          )}
        >
          {open ? (
            <ChevronDown
              className={cn(mode === "project" ? "size-3" : "size-3.5", "shrink-0")}
              aria-hidden="true"
            />
          ) : (
            <ChevronRight
              className={cn(mode === "project" ? "size-3" : "size-3.5", "shrink-0")}
              aria-hidden="true"
            />
          )}
          <span>{title}</span>
        </button>
        {allowCreate ? (
          <button
            type="button"
            onClick={() => {
              setCreateError(null);
              setCreateOpen(true);
            }}
            aria-label={createAriaLabel}
            title={createAriaLabel}
            className={createButtonClassName}
          >
            <Plus className="size-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {!open ? null : loading ? (
        <div className="space-y-1 px-2">
          <Skeleton className="h-7 w-full" />
        </div>
      ) : activeChannels.length === 0 && archivedChannels.length === 0 ? (
        <p className="px-2 py-1 text-[11px] text-secondary">{emptyLabel}</p>
      ) : (
        <div className="space-y-0.5">
          {activeChannels.map((ch) => {
            const href = channelHref(ch.roomId);
            const active = pathname === href;
            return (
              <Link
                key={ch.roomId}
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
                <Hash className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">{ch.name}</span>
                {ch.muted ? (
                  <BellOff
                    className="size-3 shrink-0 text-secondary"
                    aria-label={t("chat.channel.mutedBadgeAria")}
                  />
                ) : null}
                {ch.unreadCount > 0 ? (
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none",
                      ch.muted ? "bg-subtle text-secondary" : "bg-brand text-on-brand",
                    )}
                  >
                    {ch.unreadCount > 99 ? "99+" : ch.unreadCount}
                  </span>
                ) : null}
                {ch.defaultChannel ? (
                  <span className="shrink-0 rounded bg-subtle px-1 py-0.5 text-[9px] font-semibold text-secondary">
                    {t("chat.channel.defaultBadge")}
                  </span>
                ) : null}
              </Link>
            );
          })}

          {archivedChannels.length > 0 ? (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setArchivedOpen((v) => !v)}
                className="focus-ring flex w-full items-center gap-1 rounded-control px-2 py-1 text-[11px] font-medium text-secondary hover:bg-subtle hover:text-primary"
                aria-expanded={archivedOpen}
              >
                {archivedOpen ? (
                  <ChevronDown className="size-3 shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronRight className="size-3 shrink-0" aria-hidden="true" />
                )}
                <span>{t("chat.channel.archivedFolder").replace("{count}", String(archivedChannels.length))}</span>
              </button>
              {archivedOpen ? (
                <div className="mt-0.5 space-y-0.5 pl-1">
                  {archivedChannels.map((ch) => {
                    const href = channelHref(ch.roomId);
                    const active = pathname === href;
                    return (
                      <Link
                        key={ch.roomId}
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
                        <Lock className="size-3.5 shrink-0" aria-hidden="true" />
                        <span className="min-w-0 flex-1 truncate">{ch.name}</span>
                      </Link>
                    );
                  })}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      )}

      <CreateChannelDialog
        open={createOpen}
        mode={mode}
        availableAccounts={mode === "project" ? projectAccounts : []}
        callerAccountId={profile?.accountId ?? null}
        submitting={createBusy}
        error={createError}
        onOpenChange={setCreateOpen}
        onSubmit={handleCreate}
      />
    </div>
  );
}

export function ProjectChannelSidebarSection({
  projectId,
  projectRole,
  projectArchived,
  collapsed,
  onNavigate,
}: {
  projectId: string;
  projectRole?: ProjectRole | null;
  projectArchived?: boolean;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const { t } = useI18n();
  const allowCreate = canCreateChannel(
    "project",
    projectRole ?? null,
    Boolean(projectArchived),
  );

  return (
    <ChannelSidebarList
      mode="project"
      projectId={projectId}
      title={t("chat.channel.projectSectionTitle")}
      emptyLabel={t("chat.channel.projectSectionEmpty")}
      createAriaLabel={t("chat.channel.projectCreateAria")}
      wrapperClassName="mt-2"
      titleClassName="text-[10px] font-bold uppercase tracking-wider text-secondary"
      createButtonClassName="focus-ring grid size-5 place-items-center rounded text-secondary hover:bg-subtle hover:text-primary"
      allowCreate={allowCreate}
      collapsed={collapsed}
      onNavigate={onNavigate}
    />
  );
}

export function GlobalChannelSidebarSection({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const { t } = useI18n();
  return (
    <ChannelSidebarList
      mode="global"
      projectId={null}
      title={t("chat.channel.globalSectionTitle")}
      emptyLabel={t("chat.channel.globalSectionEmpty")}
      createAriaLabel={t("chat.channel.globalCreateAria")}
      wrapperClassName="mt-3 px-1"
      titleClassName="text-[11px] font-bold uppercase tracking-wider text-secondary"
      createButtonClassName="focus-ring grid size-6 place-items-center rounded-control text-secondary hover:bg-subtle hover:text-primary"
      allowCreate
      collapsed={collapsed}
      onNavigate={onNavigate}
    />
  );
}
