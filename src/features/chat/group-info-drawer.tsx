"use client";

import { type ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  Bell,
  BellOff,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Link2,
  LogOut,
  MessageSquare,
  Palette,
  Pencil,
  Plus,
  Share2,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { Avatar } from "@/src/components/ui/avatar";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { Input, Textarea } from "@/src/components/ui/input";
import { cn } from "@/src/lib/utils";
import { AddGroupMembersDialog } from "./add-group-members-dialog";
import { chatAttachmentApi } from "./chat-attachment-service";
import type { LightboxImageItem } from "./chat-image-attachments";
import {
  uploadChatAttachment,
  validateChatImageFile,
} from "./chat-media-upload";
import { ChatSharedMediaSection } from "./chat-shared-media-section";
import { GroupAvatar } from "./group-avatar";
import { groupChatApi, publishChatGroupsChanged } from "./group-chat-service";
import type {
  ChatGroupDetail,
  ChatGroupInviteLink,
  ChatJoinRequest,
} from "./group-types";
import type {
  ChatAccountPresence,
  LocalChatMessage,
} from "./types";
import { formatPresenceLastSeen } from "./use-chat-presence";

function formatShortDate(iso: string | null, locale: "en" | "vi"): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function formatJoinedDate(
  iso: string | null,
  locale: "en" | "vi",
  joinedPrefix: string,
  fallbackLabel: string,
): string {
  if (!iso) return fallbackLabel;
  const formatted = formatShortDate(iso, locale);
  return formatted ? `${joinedPrefix} ${formatted}` : fallbackLabel;
}

export function GroupInfoDrawer({
  open,
  group,
  currentUserId,
  projectName,
  joinRequests,
  isAdmin,
  linksRefreshKey = 0,
  messages = [],
  onOpenLightbox,
  onClose,
  onToggleApproval,
  onUpdateProfile,
  onAddMember,
  onHandleJoinRequest,
  onRemoveMember,
  onOpenTransferOnly,
  onOpenTransferOrLeave,
  onOpenArchiveGroup,
  onMessageMember,
  openingDmAccountId = null,
  presenceByAccountId = {},
  onOpenAppearance,
}: {
  open: boolean;
  group: ChatGroupDetail | null;
  currentUserId: string | null;
  projectName: string | null;
  joinRequests: ChatJoinRequest[];
  isAdmin: boolean;
  linksRefreshKey?: number;
  messages?: LocalChatMessage[];
  onOpenLightbox?: (items: LightboxImageItem[], activeIndex: number) => void;
  onClose: () => void;
  onToggleApproval: (next: boolean) => Promise<void>;
  onUpdateProfile?: (payload: {
    name?: string;
    description?: string | null;
    avatarAttachmentId?: string | null;
    removeAvatar?: boolean;
  }) => Promise<void>;
  onAddMember: (accountId: string) => Promise<void>;
  onHandleJoinRequest: (
    requestId: string,
    decision: "APPROVE" | "REJECT",
  ) => Promise<void>;
  onRemoveMember: (accountId: string) => Promise<void>;
  onOpenTransferOnly?: () => void;
  onOpenTransferOrLeave: () => void;
  onOpenArchiveGroup: () => void;
  onMessageMember?: (accountId: string) => Promise<void> | void;
  onOpenAppearance?: () => void;
  openingDmAccountId?: string | null;
  presenceByAccountId?: Record<string, ChatAccountPresence>;
}) {
  const { locale, t } = useI18n();
  const [togglingApproval, setTogglingApproval] = useState(false);
  const [togglingMute, setTogglingMute] = useState(false);
  const [mutedOverride, setMutedOverride] = useState<{
    roomId: string;
    muted: boolean;
  } | null>(null);
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [busyAccountId, setBusyAccountId] = useState<string | null>(null);
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [drawerError, setDrawerError] = useState<string | null>(null);
  const [drawerNotice, setDrawerNotice] = useState<string | null>(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftDescription, setDraftDescription] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteLinks, setInviteLinks] = useState<ChatGroupInviteLink[]>([]);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [revokingInviteId, setRevokingInviteId] = useState<string | null>(null);
  const [expiryPreset, setExpiryPreset] = useState<"1h" | "24h" | "7d" | "never">("24h");
  const [maxUsesInput, setMaxUsesInput] = useState("");
  const [lastCreatedInviteUrl, setLastCreatedInviteUrl] = useState<string | null>(null);

  const existingMemberIds = useMemo(
    () => new Set((group?.members ?? []).map((m) => m.accountId)),
    [group?.members],
  );

  const sharedMediaRefreshKey = useMemo(
    () =>
      `${linksRefreshKey}:${messages.length}:${messages.filter((message) => message.revoked).length}`,
    [linksRefreshKey, messages],
  );

  const roomId = group?.roomId ?? null;

  useEffect(() => {
    if (!drawerNotice) return;
    const timerId = window.setTimeout(() => setDrawerNotice(null), 4000);
    return () => window.clearTimeout(timerId);
  }, [drawerNotice]);

  if (!open || !group) return null;

  const isArchived = group.status === "ARCHIVED" || Boolean(group.archivedAt);
  const isMuted =
    mutedOverride && mutedOverride.roomId === group.roomId
      ? mutedOverride.muted
      : Boolean(group.muted);
  const activeCount = group.members.length;
  const adminCount = group.members.filter((m) => m.roomRole === "ADMIN").length;
  const isSoleAdminAboveThree =
    isAdmin && adminCount <= 1 && activeCount - 1 >= 3;

  async function handleToggleMute() {
    if (!group || togglingMute) return;
    const nextMuted = !isMuted;
    setTogglingMute(true);
    setDrawerError(null);
    try {
      const updated = await chatAttachmentApi.setRoomMute(
        group.roomId,
        nextMuted,
      );
      setMutedOverride({ roomId: group.roomId, muted: updated.muted });
      publishChatGroupsChanged();
      setDrawerNotice(
        updated.muted
          ? t("chat.ops.mutedNotice")
          : t("chat.ops.unmutedNotice"),
      );
    } catch (err) {
      setDrawerError(
        err instanceof Error ? err.message : t("chat.ops.muteError"),
      );
    } finally {
      setTogglingMute(false);
    }
  }

  async function handleSaveProfile() {
    if (!group || !onUpdateProfile || savingProfile) return;
    const trimmedName = draftName.trim();
    if (!trimmedName) {
      setDrawerError(t("chat.ops.groupNameRequired"));
      return;
    }
    setSavingProfile(true);
    setDrawerError(null);
    try {
      await onUpdateProfile({
        name: trimmedName,
        description: draftDescription.trim(),
      });
      setEditingProfile(false);
      setDrawerNotice(t("chat.ops.groupProfileUpdated"));
    } catch (err) {
      setDrawerError(
        err instanceof Error ? err.message : t("chat.ops.groupProfileUpdateError"),
      );
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleAvatarFileSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !group || !onUpdateProfile || uploadingAvatar) {
      event.target.value = "";
      return;
    }
    const validationError = validateChatImageFile(file);
    if (validationError === "type") {
      setDrawerError(t("chat.ops.groupAvatarInvalidType"));
      event.target.value = "";
      return;
    }
    if (validationError === "size") {
      setDrawerError(t("chat.ops.groupAvatarTooLarge"));
      event.target.value = "";
      return;
    }
    setUploadingAvatar(true);
    setDrawerError(null);
    try {
      const uploaded = await uploadChatAttachment(group.roomId, file);
      await onUpdateProfile({ avatarAttachmentId: uploaded.attachmentId });
      setDrawerNotice(t("chat.ops.groupAvatarUpdated"));
    } catch (err) {
      setDrawerError(
        err instanceof Error ? err.message : t("chat.ops.groupProfileUpdateError"),
      );
    } finally {
      setUploadingAvatar(false);
      event.target.value = "";
    }
  }

  async function handleRemoveGroupAvatar() {
    if (!group || !onUpdateProfile || uploadingAvatar) return;
    setUploadingAvatar(true);
    setDrawerError(null);
    try {
      await onUpdateProfile({ removeAvatar: true });
      setDrawerNotice(t("chat.ops.groupAvatarRemoved"));
    } catch (err) {
      setDrawerError(
        err instanceof Error ? err.message : t("chat.ops.groupProfileUpdateError"),
      );
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleToggle() {
    if (!group || togglingApproval) return;
    const nextApproval = !group.requireApproval;
    setTogglingApproval(true);
    setDrawerError(null);
    try {
      await onToggleApproval(nextApproval);
      setDrawerNotice(
        nextApproval
          ? t("chat.group.approvalTurnedOnNotice")
          : t("chat.group.approvalTurnedOffNotice"),
      );
    } catch (err) {
      setDrawerError(
        err instanceof Error ? err.message : t("chat.group.errorUpdateSettings"),
      );
    } finally {
      setTogglingApproval(false);
    }
  }

  async function handleAddMemberWithNotice(accountId: string) {
    setDrawerError(null);
    await onAddMember(accountId);
    setDrawerNotice(
      group?.requireApproval
        ? t("chat.group.memberAddedPendingNotice")
        : t("chat.group.memberAddedActiveNotice"),
    );
  }

  async function handleDecision(
    requestId: string,
    decision: "APPROVE" | "REJECT",
  ) {
    setBusyRequestId(requestId);
    setDrawerError(null);
    try {
      await onHandleJoinRequest(requestId, decision);
    } catch (err) {
      setDrawerError(
        err instanceof Error ? err.message : t("chat.group.errorJoinRequest"),
      );
    } finally {
      setBusyRequestId(null);
    }
  }

  async function handleRemove(accountId: string) {
    setBusyAccountId(accountId);
    setDrawerError(null);
    try {
      await onRemoveMember(accountId);
      setConfirmRemoveId(null);
    } catch (err) {
      setDrawerError(
        err instanceof Error ? err.message : t("chat.group.errorRemoveMember"),
      );
    } finally {
      setBusyAccountId(null);
    }
  }

  async function copyTextToClipboard(value: string) {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return;
    }
    const helper = document.createElement("textarea");
    helper.value = value;
    helper.setAttribute("readonly", "");
    helper.style.position = "fixed";
    helper.style.opacity = "0";
    document.body.appendChild(helper);
    helper.select();
    const copied = document.execCommand("copy");
    document.body.removeChild(helper);
    if (!copied) {
      throw new Error("Copy failed");
    }
  }

  function resolveAppOrigin(): string {
    const configuredAppUrl = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(
      /\/+$/,
      "",
    );
    return configuredAppUrl || window.location.origin;
  }

  async function loadInviteLinksList() {
    if (!group || !isAdmin || group.defaultGroup) return;
    setInviteLoading(true);
    try {
      const items = await groupChatApi.listInviteLinks(group.projectId, group.roomId);
      setInviteLinks(Array.isArray(items) ? items : []);
    } catch {
      setInviteLinks([]);
    } finally {
      setInviteLoading(false);
    }
  }

  async function handleToggleInviteSection() {
    const next = !inviteOpen;
    setInviteOpen(next);
    if (next && inviteLinks.length === 0) {
      await loadInviteLinksList();
    }
  }

  async function handleCreateInviteLink() {
    if (!group || creatingInvite) return;
    setCreatingInvite(true);
    setDrawerError(null);
    setDrawerNotice(null);
    try {
      const parsedMax = maxUsesInput.trim() ? Number.parseInt(maxUsesInput.trim(), 10) : null;
      const expiresInMinutes =
        expiryPreset === "1h"
          ? 60
          : expiryPreset === "24h"
            ? 1440
            : expiryPreset === "7d"
              ? 10080
              : null;
      const created = await groupChatApi.createInviteLink(group.projectId, group.roomId, {
        expiresInMinutes,
        maxUses: parsedMax && Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : null,
        neverExpires: expiryPreset === "never",
      });
      if (created.invitePath && typeof window !== "undefined") {
        setLastCreatedInviteUrl(`${resolveAppOrigin()}${created.invitePath}`);
      }
      setMaxUsesInput("");
      await loadInviteLinksList();
    } catch (err) {
      setDrawerError(
        err instanceof Error ? err.message : t("chat.ops.groupProfileUpdateError"),
      );
    } finally {
      setCreatingInvite(false);
    }
  }

  async function handleRevokeInvite(linkId: string) {
    if (!group || revokingInviteId) return;
    setRevokingInviteId(linkId);
    setDrawerError(null);
    try {
      await groupChatApi.revokeInviteLink(group.projectId, group.roomId, linkId);
      setDrawerNotice(t("chat.ops.inviteRevokedNotice"));
      await loadInviteLinksList();
    } catch (err) {
      setDrawerError(
        err instanceof Error ? err.message : t("chat.ops.groupProfileUpdateError"),
      );
    } finally {
      setRevokingInviteId(null);
    }
  }

  async function handleCopyInviteLink() {
    if (!group || typeof window === "undefined") return;
    const relativePath = group.projectId
      ? `/projects/${encodeURIComponent(group.projectId)}/chat-groups/${encodeURIComponent(group.roomId)}`
      : `/chat/groups/${encodeURIComponent(group.roomId)}`;
    const fullUrl = `${resolveAppOrigin()}${relativePath}`;
    try {
      await copyTextToClipboard(fullUrl);
      setDrawerError(null);
      setDrawerNotice(t("chat.group.linkCopiedNotice"));
    } catch {
      setDrawerError(t("chat.group.copyLinkFailedNotice"));
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={onClose}
        aria-label={t("chat.group.closeInfoLabel")}
        className="fixed inset-0 z-20 bg-overlay xl:hidden"
      />
      <aside
        aria-label={t("chat.group.infoTitle")}
        className="fixed inset-y-0 right-0 top-topbar z-30 flex w-[min(340px,100vw)] shrink-0 flex-col justify-between border-l border-default bg-surface p-4 xl:static xl:top-auto xl:z-10 xl:h-full xl:w-[340px]"
      >
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-0.5">
          <div className="flex items-center justify-between border-b border-default pb-3">
            <h2 className="text-sm font-bold text-primary">
              {t("chat.group.infoTitle")}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("chat.group.closeInfoLabel")}
              className="focus-ring grid size-7 place-items-center rounded-control text-secondary transition-colors hover:bg-subtle hover:text-primary"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>

          <div className="rounded-card border border-default bg-canvas p-3">
            <div className="flex items-start gap-2.5">
              <div className="relative shrink-0">
                <GroupAvatar
                  name={group.name}
                  avatarUrl={group.avatarUrl}
                  archived={isArchived}
                  sizeClass="size-12"
                  iconClass="size-5"
                  roundedClass="rounded-control"
                />
                {isAdmin && !isArchived && onUpdateProfile ? (
                  <>
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,.gif,image/jpeg,image/png,image/webp,image/gif"
                      onChange={(event) => void handleAvatarFileSelected(event)}
                      className="hidden"
                      aria-label={t("chat.ops.changeGroupAvatar")}
                    />
                    <button
                      type="button"
                      disabled={uploadingAvatar}
                      onClick={() => avatarInputRef.current?.click()}
                      title={t("chat.ops.changeGroupAvatar")}
                      aria-label={t("chat.ops.changeGroupAvatar")}
                      className="focus-ring absolute -bottom-1 -right-1 grid size-6 place-items-center rounded-full border border-default bg-surface text-primary shadow-sm transition-colors hover:border-brand hover:text-brand-strong disabled:opacity-50"
                    >
                      <Camera className="size-3.5" aria-hidden="true" />
                    </button>
                  </>
                ) : null}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <h3 className="truncate text-sm font-bold text-primary">
                      {group.name}
                    </h3>
                    {group.defaultGroup ? (
                      <Badge tone="brand">{t("chat.group.defaultBadge")}</Badge>
                    ) : null}
                  </div>
                  {isAdmin && !isArchived && onUpdateProfile && !editingProfile ? (
                    <button
                      type="button"
                      onClick={() => {
                        setDraftName(group.name);
                        setDraftDescription(group.description ?? "");
                        setDrawerError(null);
                        setEditingProfile(true);
                      }}
                      title={t("chat.ops.editGroupProfile")}
                      aria-label={t("chat.ops.editGroupProfile")}
                      className="focus-ring grid size-7 shrink-0 place-items-center rounded-control text-secondary transition-colors hover:bg-surface hover:text-primary"
                    >
                      <Pencil className="size-3.5" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
                <p className="mt-0.5 text-xs text-secondary">
                  {group.projectId
                    ? `${t("chat.group.belongsToProject")}: ${projectName || group.projectId.slice(0, 8)}`
                    : t("chat.group.workspaceWideGroup")}
                </p>
                <p className="mt-1 text-xs font-medium text-primary">
                  {activeCount} {t("chat.group.officialMembersUnit")}
                  {isAdmin && joinRequests.length > 0
                    ? ` · ${joinRequests.length} ${t("chat.group.pendingApprovalUnit")}`
                    : ""}
                </p>
                {isAdmin && !isArchived && onUpdateProfile ? (
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={uploadingAvatar}
                      onClick={() => avatarInputRef.current?.click()}
                      className="focus-ring text-[11px] font-medium text-brand-strong hover:underline disabled:opacity-50"
                    >
                      {uploadingAvatar
                        ? t("chat.ops.uploadingGroupAvatar")
                        : t("chat.ops.changeGroupAvatar")}
                    </button>
                    {group.avatarUrl ? (
                      <button
                        type="button"
                        disabled={uploadingAvatar}
                        onClick={() => void handleRemoveGroupAvatar()}
                        className="focus-ring text-[11px] font-medium text-danger hover:underline disabled:opacity-50"
                      >
                        {t("chat.ops.removeGroupAvatar")}
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
            {editingProfile && isAdmin && !isArchived ? (
              <div className="mt-2.5 space-y-2 border-t border-default pt-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-primary">
                    {t("chat.ops.groupNameLabel")}
                  </label>
                  <Input
                    value={draftName}
                    maxLength={120}
                    disabled={savingProfile}
                    onChange={(event) => setDraftName(event.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-primary">
                    {t("chat.ops.groupDescriptionLabel")}
                  </label>
                  <Textarea
                    rows={2}
                    value={draftDescription}
                    maxLength={500}
                    disabled={savingProfile}
                    placeholder={t("chat.ops.groupDescriptionPlaceholder")}
                    onChange={(event) => setDraftDescription(event.target.value)}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={savingProfile}
                    onClick={() => setEditingProfile(false)}
                  >
                    {t("chat.group.cancel")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    loading={savingProfile}
                    onClick={() => void handleSaveProfile()}
                  >
                    {savingProfile
                      ? t("chat.ops.savingGroupProfile")
                      : t("chat.ops.saveGroupProfile")}
                  </Button>
                </div>
              </div>
            ) : group.description ? (
              <p className="mt-2 border-t border-default pt-2 text-xs text-secondary">
                {group.description}
              </p>
            ) : null}
            {!isArchived ? (
              <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-default pt-2.5">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                    {isMuted ? (
                      <BellOff className="size-3.5 text-secondary" aria-hidden="true" />
                    ) : (
                      <Bell className="size-3.5 text-brand-strong" aria-hidden="true" />
                    )}
                    <span>
                      {isMuted
                        ? t("chat.ops.unmuteRoom")
                        : t("chat.ops.muteRoom")}
                    </span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-secondary">
                    {t("chat.ops.muteDescription")}
                  </p>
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
                    "focus-ring relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors disabled:opacity-50",
                    isMuted
                      ? "border-brand bg-brand"
                      : "border-default bg-subtle",
                  )}
                >
                  <span
                    className={cn(
                      "inline-block size-4 rounded-full bg-surface shadow-sm transition-transform",
                      isMuted ? "translate-x-5" : "translate-x-1",
                    )}
                  />
                </button>
              </div>
            ) : null}
            {!isArchived && onOpenAppearance ? (
              <button
                type="button"
                onClick={onOpenAppearance}
                className="focus-ring mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-control border border-default bg-surface px-2.5 py-1.5 text-xs font-semibold text-primary transition-colors hover:border-brand hover:bg-brand-soft/40 hover:text-brand-strong"
              >
                <Palette className="size-3.5 text-brand" aria-hidden="true" />
                <span>{t("chat.appearance.openButton")}</span>
              </button>
            ) : null}
            {!group.defaultGroup && !isArchived ? (
              <button
                type="button"
                onClick={() => void handleCopyInviteLink()}
                className="focus-ring mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-control border border-default bg-surface px-2.5 py-1.5 text-xs font-semibold text-primary transition-colors hover:border-brand hover:bg-brand-soft/40 hover:text-brand-strong"
              >
                <Share2 className="size-3.5" aria-hidden="true" />
                <span>{t("chat.group.copyInviteLinkBtn")}</span>
              </button>
            ) : null}
            {isAdmin && !isArchived && !group.defaultGroup ? (
              <div className="mt-2.5 border-t border-default pt-2.5">
                <button
                  type="button"
                  onClick={() => void handleToggleInviteSection()}
                  aria-expanded={inviteOpen}
                  className="focus-ring flex w-full items-center justify-between text-left text-xs font-semibold text-primary hover:text-brand-strong"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Link2 className="size-3.5 text-brand-strong" aria-hidden="true" />
                    <span>{t("chat.ops.inviteLinksTitle")}</span>
                  </span>
                  {inviteOpen ? (
                    <ChevronDown className="size-3.5 text-secondary" />
                  ) : (
                    <ChevronRight className="size-3.5 text-secondary" />
                  )}
                </button>
                {inviteOpen ? (
                  <div className="mt-2 space-y-2 rounded-control border border-default bg-surface p-2.5">
                    <p className="text-[11px] text-secondary">
                      {t("chat.ops.inviteLinksDesc")}
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block text-[11px] text-secondary" htmlFor="group-invite-expiry">
                        <span>{t("chat.ops.inviteExpiryLabel")}</span>
                        <select
                          id="group-invite-expiry"
                          name="expiryPreset"
                          value={expiryPreset}
                          onChange={(e) =>
                            setExpiryPreset(
                              e.target.value as "1h" | "24h" | "7d" | "never",
                            )
                          }
                          className="mt-1 h-8 w-full rounded-control border border-default bg-canvas px-2 text-xs text-primary"
                        >
                          <option value="1h">{t("chat.ops.inviteExpiry1h")}</option>
                          <option value="24h">{t("chat.ops.inviteExpiry24h")}</option>
                          <option value="7d">{t("chat.ops.inviteExpiry7d")}</option>
                          <option value="never">{t("chat.ops.inviteExpiryNever")}</option>
                        </select>
                      </label>
                      <label className="block text-[11px] text-secondary" htmlFor="group-invite-max-uses">
                        <span className="truncate">{t("chat.ops.inviteMaxUsesLabel")}</span>
                        <Input
                          id="group-invite-max-uses"
                          name="maxUses"
                          type="number"
                          min={1}
                          value={maxUsesInput}
                          onChange={(e) => setMaxUsesInput(e.target.value)}
                          placeholder="∞"
                          className="mt-1 h-8 text-xs"
                        />
                      </label>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      disabled={creatingInvite}
                      onClick={() => void handleCreateInviteLink()}
                      className="w-full text-xs"
                    >
                      {creatingInvite
                        ? t("chat.ops.inviteCreating")
                        : t("chat.ops.inviteCreateBtn")}
                    </Button>
                    {lastCreatedInviteUrl ? (
                      <div className="space-y-1.5 rounded-control border border-brand/40 bg-brand-soft/30 p-2">
                        <p className="text-[11px] font-medium text-brand-strong">
                          {t("chat.ops.inviteCreatedOneTimeHint")}
                        </p>
                        <div className="flex items-center gap-1.5">
                          <Input
                            readOnly
                            value={lastCreatedInviteUrl}
                            className="h-7 flex-1 text-[11px]"
                          />
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              void copyTextToClipboard(lastCreatedInviteUrl).then(() =>
                                setDrawerNotice(t("chat.ops.inviteCopied")),
                              );
                            }}
                            className="h-7 px-2 text-[11px]"
                          >
                            <Copy className="mr-1 size-3" />
                            {t("chat.ops.inviteCopyBtn")}
                          </Button>
                        </div>
                      </div>
                    ) : null}
                    <div className="space-y-1.5 pt-1">
                      {inviteLoading ? (
                        <p className="text-[11px] text-secondary">...</p>
                      ) : inviteLinks.length === 0 ? (
                        <p className="text-[11px] text-secondary">
                          {t("chat.ops.inviteLinksEmpty")}
                        </p>
                      ) : (
                        inviteLinks.map((link) => (
                          <div
                            key={link.id}
                            className="flex items-center justify-between gap-2 rounded-control border border-default bg-canvas px-2 py-1.5 text-[11px]"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <code className="font-mono text-primary">
                                  {link.tokenPrefix}
                                </code>
                                <Badge tone={link.status === "ACTIVE" ? "brand" : "neutral"}>
                                  {link.status === "ACTIVE"
                                    ? t("chat.ops.inviteStatusActive")
                                    : link.status === "REVOKED"
                                      ? t("chat.ops.inviteStatusRevoked")
                                      : link.status === "EXPIRED"
                                        ? t("chat.ops.inviteStatusExpired")
                                        : t("chat.ops.inviteStatusExhausted")}
                                </Badge>
                              </div>
                              <p className="mt-0.5 text-[10px] text-secondary">
                                {link.maxUses != null
                                  ? t("chat.ops.inviteUsesCount")
                                      .replace("{used}", String(link.usedCount))
                                      .replace("{max}", String(link.maxUses))
                                  : t("chat.ops.inviteUsesUnlimited").replace(
                                      "{used}",
                                      String(link.usedCount),
                                    )}
                                {link.expiresAt
                                  ? ` · ${formatShortDate(link.expiresAt, locale)}`
                                  : ""}
                              </p>
                            </div>
                            {link.status === "ACTIVE" ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="subtle"
                                disabled={revokingInviteId === link.id}
                                onClick={() => void handleRevokeInvite(link.id)}
                                className="h-7 px-2 text-[11px] text-danger-strong hover:bg-danger-soft"
                              >
                                {t("chat.ops.inviteRevokeBtn")}
                              </Button>
                            ) : null}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          {drawerNotice ? (
            <div
              role="status"
              className="rounded-control border border-success-strong/30 bg-success-soft px-3 py-2 text-xs font-medium text-success-strong"
            >
              {drawerNotice}
            </div>
          ) : null}

          {isAdmin && !isArchived && !group.defaultGroup ? (
            <div className="flex items-center justify-between rounded-card border border-default bg-surface px-3 py-2.5">
              <div className="pr-3">
                <p className="text-xs font-semibold text-primary">
                  {t("chat.group.approvalTitle")}
                </p>
                <p className="mt-0.5 text-[11px] text-secondary">
                  {t("chat.group.approvalDrawerDesc")}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={group.requireApproval}
                disabled={togglingApproval}
                onClick={() => void handleToggle()}
                className={cn(
                  "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50",
                  group.requireApproval
                    ? "bg-brand"
                    : "border border-default bg-subtle",
                )}
              >
                <span
                  className={cn(
                    "inline-block size-4 rounded-full bg-surface shadow transition-transform",
                    group.requireApproval ? "translate-x-6" : "translate-x-1",
                  )}
                />
              </button>
            </div>
          ) : null}

          {isAdmin && joinRequests.length > 0 ? (
            <div className="rounded-card border border-warning/40 bg-warning-soft/50 p-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-primary">
                  {t("chat.group.pendingHeading")} ({joinRequests.length})
                </p>
                <Badge tone="warning">{t("chat.group.actionNeededBadge")}</Badge>
              </div>
              <div className="mt-2.5 space-y-2.5">
                {joinRequests.map((req) => {
                  const display = req.displayName || req.accountId.slice(0, 8);
                  const busy = busyRequestId === req.requestId;
                  return (
                    <div
                      key={req.requestId}
                      className="rounded-control border border-default bg-surface p-2.5"
                    >
                      <div className="flex items-center gap-2">
                        <Avatar
                          name={display}
                          avatarUrl={req.avatarUrl}
                          className="size-8 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-primary">
                            {display}
                          </p>
                          <p className="truncate text-[11px] text-secondary">
                            {t("chat.group.awaitingAdminApproval")}
                          </p>
                        </div>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleDecision(req.requestId, "APPROVE")
                          }
                          className="focus-ring flex h-8 items-center justify-center rounded-control bg-success-strong px-2 text-xs font-semibold text-surface transition-opacity hover:opacity-90 disabled:opacity-50"
                        >
                          {t("chat.group.approveBtn")}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleDecision(req.requestId, "REJECT")
                          }
                          className="focus-ring flex h-8 items-center justify-center rounded-control bg-danger-soft px-2 text-xs font-semibold text-danger-strong transition-opacity hover:opacity-90 disabled:opacity-50"
                        >
                          {t("chat.group.rejectBtn")}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="rounded-card border border-default bg-surface p-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-secondary">
                {t("chat.group.membersHeading")} ({activeCount})
              </p>
              {!isArchived && !group.defaultGroup ? (
                <button
                  type="button"
                  onClick={() => setAddDialogOpen(true)}
                  className="focus-ring inline-flex items-center gap-1 rounded-control px-2 py-1 text-xs font-semibold text-brand-strong hover:bg-brand-soft"
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  <span>{t("chat.group.addBtn")}</span>
                </button>
              ) : null}
            </div>
            <p className="mt-0.5 text-[11px] text-secondary">
              {group.defaultGroup
                ? t("chat.group.defaultSyncNote")
                : t("chat.group.customMemberNote")}
            </p>

            <div className="mt-2.5 space-y-2">
              {group.members.map((m) => {
                const isSelf = m.accountId === currentUserId;
                const display = m.displayName || m.accountId.slice(0, 8);
                const canRemove =
                  isAdmin &&
                  !group.defaultGroup &&
                  !isArchived &&
                  !isSelf &&
                  activeCount > 3;
                const canMessage = !isSelf && Boolean(onMessageMember);
                const dmBusy = openingDmAccountId === m.accountId;
                const messageLabel = t("chat.group.messageMemberTitle").replace(
                  "{name}",
                  display,
                );
                const joinedText = formatJoinedDate(
                  m.joinedAt,
                  locale,
                  t("chat.group.joinedPrefix"),
                  t("chat.group.groupMemberFallback"),
                );
                const roleBadgeInline =
                  m.roomRole === "ADMIN" ? (
                    <span className="shrink-0 rounded-full bg-brand-soft px-1.5 py-0.5 text-[10px] font-semibold text-brand-strong">
                      {t("chat.group.roleAdmin")}
                    </span>
                  ) : null;
                const memberPresence = presenceByAccountId[m.accountId];
                const presenceSubtext = memberPresence
                  ? memberPresence.status === "ONLINE"
                    ? t("chat.presence.online")
                    : memberPresence.status === "UNAVAILABLE"
                      ? t("chat.presence.unavailable")
                      : (formatPresenceLastSeen(
                          memberPresence.lastSeenAt,
                          locale,
                          t("chat.presence.lastSeen"),
                        ) ?? t("chat.presence.offline"))
                  : null;
                const presenceDotClass =
                  memberPresence?.status === "ONLINE"
                    ? "bg-success"
                    : "bg-secondary/40";
                const avatarWithPresence = (
                  <span className="relative shrink-0">
                    <Avatar
                      name={display}
                      avatarUrl={m.avatarUrl}
                      className="size-8 shrink-0"
                    />
                    {memberPresence ? (
                      <span
                        title={presenceSubtext ?? undefined}
                        className={cn(
                          "absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-surface",
                          presenceDotClass,
                        )}
                      />
                    ) : null}
                  </span>
                );

                return (
                  <div
                    key={m.accountId}
                    className="flex items-center gap-1.5 rounded-control py-1"
                  >
                    {canMessage ? (
                      <button
                        type="button"
                        disabled={dmBusy}
                        onClick={() => void onMessageMember?.(m.accountId)}
                        title={messageLabel}
                        className="focus-ring flex min-w-0 flex-1 items-center gap-2.5 rounded-control px-1 py-0.5 text-left transition-colors hover:bg-subtle disabled:opacity-50"
                      >
                        {avatarWithPresence}
                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate text-xs font-semibold text-primary">
                              {display}
                            </span>
                            {roleBadgeInline}
                          </div>
                          <p className="truncate text-[11px] text-secondary">
                            {presenceSubtext ?? joinedText}
                          </p>
                        </div>
                      </button>
                    ) : (
                      <div className="flex min-w-0 flex-1 items-center gap-2.5 px-1 py-0.5">
                        {avatarWithPresence}
                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate text-xs font-semibold text-primary">
                              {display}
                              {isSelf ? ` (${t("chat.group.you")})` : ""}
                            </span>
                            {roleBadgeInline}
                          </div>
                          <p className="truncate text-[11px] text-secondary">
                            {presenceSubtext ?? joinedText}
                          </p>
                        </div>
                      </div>
                    )}
                    {canMessage ? (
                      <button
                        type="button"
                        disabled={dmBusy}
                        onClick={() => void onMessageMember?.(m.accountId)}
                        title={messageLabel}
                        aria-label={messageLabel}
                        className="focus-ring inline-flex size-7 shrink-0 items-center justify-center rounded-control text-secondary transition-colors hover:bg-brand-soft hover:text-brand-strong disabled:opacity-50"
                      >
                        <MessageSquare className="size-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                    {canRemove ? (
                      confirmRemoveId === m.accountId ? (
                        <button
                          type="button"
                          disabled={busyAccountId === m.accountId}
                          onClick={() => void handleRemove(m.accountId)}
                          className="focus-ring inline-flex size-7 shrink-0 items-center justify-center rounded-control bg-danger text-on-danger"
                          title={t("chat.group.confirmRemoveTitle")}
                        >
                          <Check className="size-3.5" aria-hidden="true" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveId(m.accountId)}
                          className="focus-ring inline-flex size-7 shrink-0 items-center justify-center rounded-control text-secondary hover:bg-danger-soft hover:text-danger-strong"
                          title={t("chat.group.removeMemberTitle")}
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </button>
                      )
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>

          <ChatSharedMediaSection
            roomId={roomId}
            open={open}
            refreshKey={sharedMediaRefreshKey}
            defaultExpanded
            onOpenLightbox={onOpenLightbox}
          />

          {drawerError ? (
            <div
              role="alert"
              className="rounded-control border border-danger bg-danger-soft px-3 py-2 text-xs text-danger-strong"
            >
              {drawerError}
            </div>
          ) : null}
        </div>

        {!group.defaultGroup && !isArchived ? (
          <div className="mt-3 space-y-2 border-t border-default pt-3">
            {isAdmin && activeCount > 1 && onOpenTransferOnly ? (
              <button
                type="button"
                onClick={onOpenTransferOnly}
                className="focus-ring flex w-full items-center justify-center gap-2 rounded-control border border-default bg-canvas px-3 py-2.5 text-xs font-semibold text-primary transition-colors hover:bg-subtle"
              >
                <ShieldCheck className="size-4 text-brand" aria-hidden="true" />
                <span>{t("chat.ops.transferAdminBtn")}</span>
              </button>
            ) : null}
            {isAdmin ? (
              <button
                type="button"
                onClick={onOpenArchiveGroup}
                className="focus-ring flex w-full items-center justify-center gap-2 rounded-control border border-default bg-canvas px-3 py-2.5 text-xs font-semibold text-primary transition-colors hover:bg-subtle"
              >
                <Archive className="size-4" aria-hidden="true" />
                <span>{t("chat.group.archiveGroupBtn")}</span>
              </button>
            ) : null}
            <button
              type="button"
              disabled={activeCount <= 3}
              onClick={onOpenTransferOrLeave}
              className="focus-ring flex w-full items-center justify-center gap-2 rounded-control border border-danger/30 bg-danger-soft px-3 py-2.5 text-xs font-semibold text-danger-strong transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <LogOut className="size-4" aria-hidden="true" />
              <span>
                {isSoleAdminAboveThree
                  ? t("chat.group.transferAndLeaveButton")
                  : t("chat.group.leaveGroupBtn")}
              </span>
            </button>
            {activeCount <= 3 ? (
              <p className="text-center text-[10px] leading-snug text-secondary">
                {t("chat.group.minThreeLeaveHint")}
              </p>
            ) : null}
          </div>
        ) : null}
      </aside>

      <AddGroupMembersDialog
        open={addDialogOpen}
        projectId={group.projectId}
        groupName={group.name}
        existingAccountIds={existingMemberIds}
        onOpenChange={setAddDialogOpen}
        onAddMember={handleAddMemberWithNotice}
      />
    </>
  );
}
