"use client";

import { Archive, Bell, BellOff, Hash, Info, Lock, RotateCcw, Search, ShieldCheck, Trash2, UserPlus, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { useToast } from "@/src/components/providers/toast-provider";
import { Avatar } from "@/src/components/ui/avatar";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { chatAttachmentApi } from "@/src/features/chat/chat-attachment-service";
import { cn } from "@/src/lib/utils";
import { channelErrorMessage, notifyChannelsChanged } from "./channel-service";
import type {
  ChannelScopeMode,
  ChatChannelDetail,
  ChatChannelJoinRequest,
  ChatChannelMember,
  JoinRequestDecision,
} from "./types";

function roleBadgeTone(role: string | null): "brand" | "warning" | "neutral" {
  if (role === "OWNER" || role === "ADMIN") return "brand";
  if (role === "VIEWER") return "warning";
  return "neutral";
}

function formatDate(iso: string | null, locale: string): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function ChannelInfoDrawer({
  mode,
  channel,
  canAddMember,
  canArchiveOrRestore,
  canManageApprovals,
  canRemoveMember,
  archiveBusy,
  togglingApproval,
  removingAccountId,
  joinRequests,
  busyRequestId,
  onClose,
  onOpenAddMember,
  onRemoveMember,
  onToggleArchive,
  onToggleRequireApproval,
  onHandleJoinRequest,
  onMutedChange,
}: {
  mode: ChannelScopeMode;
  channel: ChatChannelDetail;
  canAddMember: boolean;
  canArchiveOrRestore: boolean;
  canManageApprovals: boolean;
  canRemoveMember: (member: ChatChannelMember) => boolean;
  archiveBusy: boolean;
  togglingApproval: boolean;
  removingAccountId: string | null;
  joinRequests: ChatChannelJoinRequest[];
  busyRequestId: string | null;
  onClose: () => void;
  onOpenAddMember: () => void;
  onRemoveMember: (member: ChatChannelMember) => void;
  onToggleArchive: () => void;
  onToggleRequireApproval: () => void;
  onHandleJoinRequest: (requestId: string, decision: JoinRequestDecision) => void;
  onMutedChange?: (muted: boolean) => void;
}) {
  const { locale, t } = useI18n();
  const { toast } = useToast();
  const [memberQuery, setMemberQuery] = useState("");
  const [togglingMute, setTogglingMute] = useState(false);
  const archived = channel.archivedAt !== null;
  const muted = Boolean(channel.muted);

  const handleToggleMute = async () => {
    if (togglingMute) return;
    setTogglingMute(true);
    try {
      const updated = await chatAttachmentApi.setRoomMute(channel.roomId, !muted);
      onMutedChange?.(updated.muted);
      notifyChannelsChanged();
      toast({
        title: updated.muted ? t("chat.channel.toastMuteOn") : t("chat.channel.toastMuteOff"),
      });
    } catch (error) {
      toast({
        title: t("chat.channel.errGeneric"),
        description: channelErrorMessage(error, t),
        tone: "danger",
      });
    } finally {
      setTogglingMute(false);
    }
  };

  const filteredMembers = useMemo(() => {
    const normalized = memberQuery.trim().toLowerCase();
    if (!normalized) return channel.members;
    return channel.members.filter((member) => {
      const displayName = (member.displayName?.trim() || member.accountId.slice(0, 8)).toLowerCase();
      const displayedRole = (
        mode === "project" && member.projectRole ? member.projectRole : member.roomRole
      ).toLowerCase();
      return (
        displayName.includes(normalized) ||
        member.accountId.toLowerCase().includes(normalized) ||
        displayedRole.includes(normalized)
      );
    });
  }, [channel.members, memberQuery, mode]);

  return (
    <>
      <button
        type="button"
        onClick={onClose}
        aria-label={t("chat.channel.infoClose")}
        className="fixed inset-0 z-20 bg-overlay xl:hidden"
      />
      <aside
        aria-label={t("chat.channel.infoTitle")}
        className="fixed inset-y-0 right-0 top-topbar z-30 flex min-h-0 w-[min(19rem,100vw)] shrink-0 flex-col overflow-hidden border-l border-default bg-surface xl:static xl:top-auto xl:z-10 xl:h-full xl:w-[19rem]"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-default px-4 py-3">
          <h2 className="text-sm font-bold text-primary">{t("chat.channel.infoTitle")}</h2>
          <Button variant="icon" onClick={onClose} aria-label={t("chat.channel.infoClose")}>
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
        <div className="rounded-card border border-default bg-canvas p-3.5">
          <div className="flex items-start gap-2.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-control bg-brand text-on-brand">
              <Hash className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-primary"># {channel.name}</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                <Badge tone="neutral">
                  {mode === "project" ? t("chat.channel.projectType") : t("chat.channel.globalType")}
                </Badge>
                {channel.defaultChannel ? <Badge tone="brand">{t("chat.channel.defaultBadge")}</Badge> : null}
                {archived ? (
                  <Badge tone="warning">
                    <Lock className="size-3" aria-hidden="true" />
                    {t("chat.channel.archivedBadge")}
                  </Badge>
                ) : null}
              </div>
            </div>
          </div>

          {channel.description ? (
            <p className="mt-3 text-xs leading-5 text-secondary">{channel.description}</p>
          ) : null}

          <dl className="mt-3 space-y-1 border-t border-default pt-2.5 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-secondary">{t("chat.channel.createdAtLabel")}</dt>
              <dd className="font-medium text-primary">{formatDate(channel.createdAt, locale)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-secondary">{t("chat.channel.membersCountLabel")}</dt>
              <dd className="font-medium text-primary">
                {t("chat.channel.membersUnit").replace("{count}", String(channel.members.length))}
              </dd>
            </div>
          </dl>
        </div>

        <div className="flex items-center justify-between rounded-card border border-default bg-surface px-3 py-2.5">
          <div className="pr-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-primary">
              {muted ? (
                <BellOff className="size-3.5 text-secondary" aria-hidden="true" />
              ) : (
                <Bell className="size-3.5 text-brand" aria-hidden="true" />
              )}
              <span>{t("chat.channel.muteTitle")}</span>
            </p>
            <p className="mt-0.5 text-[11px] text-secondary">{t("chat.channel.muteDesc")}</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={muted}
            aria-label={t("chat.channel.muteTitle")}
            disabled={togglingMute}
            onClick={() => void handleToggleMute()}
            className={cn(
              "focus-ring relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50",
              muted ? "bg-brand" : "border border-default bg-subtle",
            )}
          >
            <span
              className={cn(
                "inline-block size-4 rounded-full bg-surface shadow transition-transform",
                muted ? "translate-x-6" : "translate-x-1",
              )}
            />
          </button>
        </div>

        {canManageApprovals && !archived && !channel.defaultChannel ? (
          <div className="flex items-center justify-between rounded-card border border-default bg-surface px-3 py-2.5">
            <div className="pr-3">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                <ShieldCheck className="size-3.5 text-brand" aria-hidden="true" />
                <span>{t("chat.channel.approvalTitle")}</span>
              </p>
              <p className="mt-0.5 text-[11px] text-secondary">
                {t("chat.channel.approvalDrawerDesc")}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={channel.requireApproval}
              disabled={togglingApproval}
              onClick={onToggleRequireApproval}
              className={cn(
                "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50",
                channel.requireApproval ? "bg-brand" : "border border-default bg-subtle",
              )}
            >
              <span
                className={cn(
                  "inline-block size-4 rounded-full bg-surface shadow transition-transform",
                  channel.requireApproval ? "translate-x-6" : "translate-x-1",
                )}
              />
            </button>
          </div>
        ) : null}

        {canManageApprovals && joinRequests.length > 0 ? (
          <div className="rounded-card border border-warning/40 bg-warning-soft/50 p-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-primary">
                {t("chat.channel.pendingHeading")} ({joinRequests.length})
              </p>
              <Badge tone="warning">{t("chat.channel.actionNeededBadge")}</Badge>
            </div>
            <div className="mt-2.5 space-y-2.5">
              {joinRequests.map((req) => {
                const display = req.displayName?.trim() || req.accountId.slice(0, 8);
                const busy = busyRequestId === req.requestId;
                return (
                  <div
                    key={req.requestId}
                    className="rounded-control border border-default bg-surface p-2.5"
                  >
                    <div className="flex items-center gap-2">
                      <Avatar name={display} avatarUrl={req.avatarUrl} className="size-8 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-primary">{display}</p>
                        <p className="truncate text-[11px] text-secondary">
                          {t("chat.channel.awaitingApproval")}
                        </p>
                      </div>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onHandleJoinRequest(req.requestId, "APPROVE")}
                        className="focus-ring flex h-8 items-center justify-center rounded-control bg-success-strong px-2 text-xs font-semibold text-surface transition-opacity hover:opacity-90 disabled:opacity-50"
                      >
                        {t("chat.channel.approveBtn")}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onHandleJoinRequest(req.requestId, "REJECT")}
                        className="focus-ring flex h-8 items-center justify-center rounded-control bg-danger-soft px-2 text-xs font-semibold text-danger-strong transition-opacity hover:opacity-90 disabled:opacity-50"
                      >
                        {t("chat.channel.rejectBtn")}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        <div>
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-secondary">
              {t("chat.channel.membersHeading").replace("{count}", String(channel.members.length))}
            </h3>
            {canAddMember ? (
              <Button type="button" variant="subtle" size="sm" onClick={onOpenAddMember}>
                <UserPlus className="size-3.5" aria-hidden="true" />
                <span>{t("chat.channel.addBtn")}</span>
              </Button>
            ) : null}
          </div>

          <div className="relative mb-2.5">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-secondary"
              aria-hidden="true"
            />
            <input
              type="text"
              value={memberQuery}
              onChange={(event) => setMemberQuery(event.target.value)}
              placeholder={t("chat.channel.memberSearchPlaceholder")}
              aria-label={t("chat.channel.memberSearchAria")}
              className="focus-ring h-8 w-full rounded-control border border-default bg-canvas pl-8 pr-7 text-xs text-primary placeholder:text-secondary"
            />
            {memberQuery ? (
              <button
                type="button"
                onClick={() => setMemberQuery("")}
                aria-label={t("chat.channel.clearSearchAria")}
                className="focus-ring absolute right-1.5 top-1/2 grid size-5 -translate-y-1/2 place-items-center rounded text-secondary hover:bg-subtle hover:text-primary"
              >
                <X className="size-3" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          {filteredMembers.length === 0 && memberQuery.trim() ? (
            <p className="rounded-control border border-dashed border-default bg-canvas px-3 py-4 text-center text-xs text-secondary">
              {t("chat.channel.pickerNoMatch").replace("{query}", memberQuery.trim())}
            </p>
          ) : (
            <ul className="max-h-[13.25rem] space-y-2 overflow-y-auto pr-1">
              {filteredMembers.map((member) => {
                const displayName = member.displayName?.trim() || member.accountId.slice(0, 8);
                const displayedRole =
                  mode === "project" && member.projectRole ? member.projectRole : member.roomRole;
                const removable = canRemoveMember(member);
                return (
                  <li
                    key={member.id}
                    className="flex items-center justify-between gap-2 rounded-control border border-default bg-surface px-2.5 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar name={displayName} avatarUrl={member.avatarUrl} className="size-7" />
                      <span className="truncate text-sm font-medium text-primary">{displayName}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Badge tone={roleBadgeTone(displayedRole)}>{displayedRole}</Badge>
                      {removable ? (
                        <Button
                          type="button"
                          variant="icon"
                          className="size-7 text-danger hover:bg-danger-soft"
                          loading={removingAccountId === member.accountId}
                          onClick={() => onRemoveMember(member)}
                          aria-label={t("chat.channel.removeMemberAria").replace("{name}", displayName)}
                          title={t("chat.channel.removeMemberTitle").replace("{name}", displayName)}
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </Button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="mt-3 flex items-start gap-2 rounded-control border border-default bg-subtle/60 p-2.5 text-xs text-secondary">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <span>
              {channel.defaultChannel
                ? t("chat.channel.defaultRuleHint")
                : mode === "project"
                  ? t("chat.channel.projectRuleHint")
                  : t("chat.channel.globalRuleHint")}
            </span>
          </div>
        </div>

        {canArchiveOrRestore ? (
          <div className="rounded-card border border-default bg-canvas p-3.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-secondary">
              {t("chat.channel.adminSectionHeading")}
            </h3>
            <p className="mt-1.5 text-xs leading-5 text-secondary">
              {archived
                ? t("chat.channel.adminArchivedHint")
                : t("chat.channel.adminActiveHint")}
            </p>
            <Button
              type="button"
              variant={archived ? "primary" : "secondary"}
              className={
                archived
                  ? "mt-3 w-full"
                  : "mt-3 w-full border-danger/40 text-danger hover:bg-danger-soft hover:text-danger-strong"
              }
              loading={archiveBusy}
              onClick={onToggleArchive}
            >
              {archived ? (
                <>
                  <RotateCcw className="size-4" aria-hidden="true" />
                  <span>{t("chat.channel.restoreBtn")}</span>
                </>
              ) : (
                <>
                  <Archive className="size-4" aria-hidden="true" />
                  <span>{t("chat.channel.archiveBtn")}</span>
                </>
              )}
            </Button>
          </div>
        ) : null}
      </div>
    </aside>
    </>
  );
}
