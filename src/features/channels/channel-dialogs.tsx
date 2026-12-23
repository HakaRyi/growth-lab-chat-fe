"use client";

import { useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Archive,
  AtSign,
  Bookmark,
  CalendarClock,
  Check,
  FileText,
  Hash,
  Paperclip,
  Pin,
  PinOff,
  RotateCcw,
  Search,
  Share2,
  ShieldCheck,
  Smile,
  Users,
  X,
} from "lucide-react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { Avatar } from "@/src/components/ui/avatar";
import { Button } from "@/src/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/src/components/ui/dialog";
import { Input, Textarea } from "@/src/components/ui/input";
import { Skeleton } from "@/src/components/ui/skeleton";
import { ChatEmojiPicker } from "@/src/features/chat/chat-emoji-picker";
import { deletePendingAttachment } from "@/src/features/chat/chat-attachment-service";
import {
  CHAT_MAX_CHANNEL_POST_ATTACHMENTS,
  classifyChatAttachmentFile,
  formatAttachmentFileSize,
  uploadChatAttachment,
} from "@/src/features/chat/chat-media-upload";
import { chatApi } from "@/src/features/chat/chat-service";
import { groupChatApi } from "@/src/features/chat/group-chat-service";
import type { ChatAccountSummary, ChatAttachmentMediaKind } from "@/src/features/chat/types";
import { ProjectDirectoryContext } from "@/src/features/projects/project-directory-provider";
import { cn } from "@/src/lib/utils";
import { countUnicodeCodePoints } from "./channel-permissions";
import { plainTextToEditorHtml } from "./channel-rich-text";
import {
  ChannelRichTextEditor,
  type ChannelRichTextEditorHandle,
} from "./channel-rich-text-editor";
import { channelApi } from "./channel-service";
import { ProjectMemberPicker, type SelectableAccount } from "./project-member-picker";
import type {
  ChannelScopeMode,
  ChatChannelDetail,
  ChatChannelMember,
  ChatChannelPost,
  ChatChannelSummary,
  ChatPostCategory,
  CreateChannelInput,
  SaveChannelPostInput,
} from "./types";

export type { SelectableAccount };

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function GlobalAccountSearchPicker({
  excludedAccountIds,
  selectedIds,
  onChange,
  disabled,
  label,
  autoFocusSearch = false,
}: {
  excludedAccountIds: ReadonlySet<string>;
  selectedIds: string[];
  onChange: (nextIds: string[]) => void;
  disabled?: boolean;
  label: string;
  autoFocusSearch?: boolean;
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ChatAccountSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedAccounts, setSelectedAccounts] = useState<Record<string, ChatAccountSummary>>({});

  useEffect(() => {
    let cancelled = false;
    const trimmed = query.trim();
    const timer = window.setTimeout(() => {
      void chatApi
        .searchDirectMessageCandidates(trimmed, 20)
        .then((items) => {
          if (!cancelled) {
            setResults(Array.isArray(items) ? items : []);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setResults([]);
          }
        })
        .finally(() => {
          if (!cancelled) {
            setLoading(false);
          }
        });
    }, trimmed ? 250 : 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const visibleCandidates = useMemo(
    () => results.filter((acc) => !excludedAccountIds.has(acc.accountId)),
    [results, excludedAccountIds],
  );

  const toggleAccount = (account: ChatAccountSummary) => {
    if (disabled) return;
    if (selectedIds.includes(account.accountId)) {
      onChange(selectedIds.filter((id) => id !== account.accountId));
      return;
    }
    setSelectedAccounts((prev) => ({ ...prev, [account.accountId]: account }));
    onChange([...selectedIds, account.accountId]);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-primary">{label}</span>
        {selectedIds.length > 0 ? (
          <span className="text-xs font-medium text-brand-strong">
            {t("chat.channel.selectedCount").replace("{count}", String(selectedIds.length))}
          </span>
        ) : null}
      </div>

      {selectedIds.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {selectedIds.map((id) => {
            const acc = selectedAccounts[id];
            const display = acc?.displayName || acc?.email || id.slice(0, 8);
            return (
              <span
                key={id}
                className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand-strong"
              >
                <span className="max-w-40 truncate">{display}</span>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange(selectedIds.filter((item) => item !== id))}
                  aria-label={t("chat.channel.deselectAria").replace("{name}", display)}
                  className="focus-ring rounded-full p-0.5 hover:bg-brand/15"
                >
                  <X className="size-3" aria-hidden="true" />
                </button>
              </span>
            );
          })}
        </div>
      ) : null}

      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-secondary"
          aria-hidden="true"
        />
        <Input
          value={query}
          onChange={(e) => {
            setLoading(true);
            setQuery(e.target.value);
          }}
          placeholder={t("chat.channel.accountSearchPlaceholder")}
          className="pl-9"
          disabled={disabled}
          autoFocus={autoFocusSearch}
        />
      </div>

      <div className="max-h-48 overflow-y-auto rounded-control border border-default bg-surface">
        {loading ? (
          <div className="space-y-2 p-2.5">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
        ) : visibleCandidates.length === 0 ? (
          <p className="p-3 text-center text-xs text-secondary">
            {query.trim()
              ? t("chat.channel.accountNoMatch")
              : t("chat.channel.accountEmpty")}
          </p>
        ) : (
          <div className="divide-y divide-default/60">
            {visibleCandidates.map((acc) => {
              const checked = selectedIds.includes(acc.accountId);
              const name = acc.displayName || acc.email;
              return (
                <button
                  key={acc.accountId}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggleAccount(acc)}
                  aria-pressed={checked}
                  className={cn(
                    "focus-ring flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors hover:bg-subtle",
                    checked && "bg-brand-soft/45",
                  )}
                >
                  <Avatar name={name} avatarUrl={acc.avatarUrl} className="size-8 shrink-0 text-xs" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-primary">{name}</p>
                    <p className="truncate text-xs text-secondary">{acc.email}</p>
                  </div>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "grid size-5 shrink-0 place-items-center rounded border",
                      checked
                        ? "border-brand bg-brand text-on-brand"
                        : "border-default bg-surface",
                    )}
                  >
                    {checked ? <Check className="size-3.5" /> : null}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function CreateChannelForm({
  mode,
  candidates,
  callerAccountId,
  submitting,
  error,
  onCancel,
  onSubmit,
}: {
  mode: ChannelScopeMode;
  candidates: SelectableAccount[];
  callerAccountId: string | null;
  submitting: boolean;
  error: string | null;
  onCancel: () => void;
  onSubmit: (input: CreateChannelInput) => Promise<void>;
}) {
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [requireApproval, setRequireApproval] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const excludedSelfSet = useMemo(
    () => (callerAccountId ? new Set([callerAccountId]) : new Set<string>()),
    [callerAccountId],
  );

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setLocalError(t("chat.channel.errNameRequired"));
      return;
    }
    if (countUnicodeCodePoints(trimmedName) > 120) {
      setLocalError(t("chat.channel.errNameMax"));
      return;
    }
    const trimmedDesc = description.trim();
    if (countUnicodeCodePoints(trimmedDesc) > 500) {
      setLocalError(t("chat.channel.errDescMax"));
      return;
    }

    setLocalError(null);
    await onSubmit({
      name: trimmedName,
      description: trimmedDesc || undefined,
      memberAccountIds: selectedIds,
      requireApproval,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-4">
      <div>
        <label htmlFor="channel-name-input" className="mb-1.5 block text-sm font-semibold text-primary">
          {t("chat.channel.nameLabel")} <span className="text-danger">*</span>
        </label>
        <Input
          id="channel-name-input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("chat.channel.namePlaceholder")}
          maxLength={240}
          autoFocus
        />
        <p className="mt-1 text-xs text-secondary">
          {t("chat.channel.charsCount120").replace("{count}", String(countUnicodeCodePoints(name.trim())))}
        </p>
      </div>

      <div>
        <label htmlFor="channel-desc-input" className="mb-1.5 block text-sm font-semibold text-primary">
          {t("chat.channel.descLabel")}
        </label>
        <Textarea
          id="channel-desc-input"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={t("chat.channel.descPlaceholder")}
          className="min-h-20"
        />
        <p className="mt-1 text-xs text-secondary">
          {t("chat.channel.charsCount500").replace("{count}", String(countUnicodeCodePoints(description.trim())))}
        </p>
      </div>

      <div className="flex items-center justify-between rounded-card border border-default bg-canvas px-3.5 py-2.5">
        <div className="pr-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-primary">
            <ShieldCheck className="size-4 text-brand" aria-hidden="true" />
            {t("chat.channel.approvalTitle")}
          </p>
          <p className="mt-0.5 text-[11px] text-secondary">
            {t("chat.channel.approvalCreateDesc")}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={requireApproval}
          disabled={submitting}
          onClick={() => setRequireApproval((v) => !v)}
          className={cn(
            "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50",
            requireApproval ? "bg-brand" : "border border-default bg-subtle",
          )}
        >
          <span
            className={cn(
              "inline-block size-4 rounded-full bg-surface shadow transition-transform",
              requireApproval ? "translate-x-6" : "translate-x-1",
            )}
          />
        </button>
      </div>

      {mode === "project" ? (
        <ProjectMemberPicker
          members={candidates}
          selectedIds={selectedIds}
          onChange={setSelectedIds}
          disabled={submitting}
          label={t("chat.channel.initialMembersLabel")}
          emptyMessage={t("chat.channel.initialMembersEmpty")}
        />
      ) : (
        <GlobalAccountSearchPicker
          excludedAccountIds={excludedSelfSet}
          selectedIds={selectedIds}
          onChange={setSelectedIds}
          disabled={submitting}
          label={t("chat.channel.inviteOptionalLabel")}
        />
      )}

      {localError || error ? (
        <div role="alert" className="rounded-control border border-danger bg-danger-soft px-3 py-2 text-sm text-danger-strong">
          {localError ?? error}
        </div>
      ) : null}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={submitting}>
          {t("chat.channel.cancelBtn")}
        </Button>
        <Button type="submit" loading={submitting}>
          {t("chat.channel.createBtn")}
        </Button>
      </div>
    </form>
  );
}

export function CreateChannelDialog({
  open,
  mode,
  availableAccounts,
  callerAccountId,
  submitting,
  error,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  mode: ChannelScopeMode;
  availableAccounts: SelectableAccount[];
  callerAccountId: string | null;
  submitting: boolean;
  error: string | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: CreateChannelInput) => Promise<void>;
}) {
  const { t } = useI18n();
  const candidates = useMemo(
    () => availableAccounts.filter((acc) => acc.accountId !== callerAccountId),
    [availableAccounts, callerAccountId],
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[min(32rem,calc(100vw-2rem))] overflow-y-auto">
        <DialogTitle>
          {mode === "project"
            ? t("chat.channel.createProjectDialogTitle")
            : t("chat.channel.createGlobalDialogTitle")}
        </DialogTitle>
        <DialogDescription>
          {mode === "project"
            ? t("chat.channel.createProjectDialogDesc")
            : t("chat.channel.createGlobalDialogDesc")}
        </DialogDescription>
        {open ? (
          <CreateChannelForm
            mode={mode}
            candidates={candidates}
            callerAccountId={callerAccountId}
            submitting={submitting}
            error={error}
            onCancel={() => onOpenChange(false)}
            onSubmit={onSubmit}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

interface LocalChannelPendingFile {
  id: string;
  file: File;
  mediaKind: ChatAttachmentMediaKind;
  previewUrl: string | null;
}

interface MentionMatch {
  start: number;
  end: number;
  query: string;
}

type MentionCandidate =
  | { kind: "all"; key: "all"; label: string; description: string }
  | { kind: "member"; key: string; label: string; member: ChatChannelMember };

const ALLOWED_FILE_INPUT_ACCEPT =
  "image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip";

const DEFAULT_VIETNAM_TIMEZONE = "Asia/Ho_Chi_Minh";

const COMMON_SCHEDULE_TIMEZONES: ReadonlyArray<{ value: string; label: string }> = [
  { value: DEFAULT_VIETNAM_TIMEZONE, label: "Asia/Vietnam (UTC+7)" },
  { value: "UTC", label: "UTC (UTC+0)" },
  { value: "Asia/Singapore", label: "Asia/Singapore (UTC+8)" },
  { value: "Asia/Tokyo", label: "Asia/Tokyo (UTC+9)" },
  { value: "Europe/London", label: "Europe/London" },
  { value: "America/New_York", label: "America/New_York" },
];

function normalizeScheduleTimezone(tz: string | null | undefined): string {
  const trimmed = tz?.trim();
  if (!trimmed || trimmed === "Asia/Saigon") {
    return DEFAULT_VIETNAM_TIMEZONE;
  }
  return trimmed;
}

function toLocalDateTimeInputValue(iso: string | null | undefined, offsetMinutes = 60): string {
  const date = iso ? new Date(iso) : new Date(Date.now() + offsetMinutes * 60_000);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function findActiveMentionMatch(text: string, caretPos: number): MentionMatch | null {
  const before = text.slice(0, caretPos);
  const match = /(?:^|\s)@([^\s@]*)$/.exec(before);
  if (!match) return null;
  const atOffset = match[0].indexOf("@");
  const start = match.index + atOffset;
  return {
    start,
    end: caretPos,
    query: match[1] ?? "",
  };
}

function PostEditorForm({
  roomId,
  members,
  currentUserAccountId,
  editingPost,
  initialScheduleOpen = false,
  submitting,
  error,
  onCancel,
  onSubmit,
}: {
  roomId?: string | null;
  members: ChatChannelMember[];
  currentUserAccountId?: string | null;
  editingPost: ChatChannelPost | null;
  initialScheduleOpen?: boolean;
  submitting: boolean;
  error: string | null;
  onCancel: () => void;
  onSubmit: (input: SaveChannelPostInput) => Promise<void>;
}) {
  const { t } = useI18n();
  const [title, setTitle] = useState(editingPost?.title ?? "");
  const [category, setCategory] = useState<ChatPostCategory>(editingPost?.postCategory ?? "GENERAL");
  const [content, setContent] = useState(editingPost?.content ?? "");
  const [initialEditorHtml] = useState(
    () => editingPost?.contentHtml || plainTextToEditorHtml(editingPost?.content),
  );
  const [contentHtml, setContentHtml] = useState<string>(initialEditorHtml);
  const [localError, setLocalError] = useState<string | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);

  const isCreateMode = editingPost === null;
  const isUnpublishedMode =
    isCreateMode ||
    (editingPost?.publicationStatus !== undefined && editingPost.publicationStatus !== "PUBLISHED");
  const [scheduleEnabled, setScheduleEnabled] = useState<boolean>(
    () => Boolean(initialScheduleOpen || editingPost?.publicationStatus === "SCHEDULED"),
  );
  const [scheduleLocalValue, setScheduleLocalValue] = useState<string>(
    () => toLocalDateTimeInputValue(editingPost?.scheduledAt ?? null, 60),
  );
  const [scheduleTimezone, setScheduleTimezone] = useState<string>(
    () => normalizeScheduleTimezone(editingPost?.scheduleTimezone),
  );
  const timezoneOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const opt of COMMON_SCHEDULE_TIMEZONES) {
      map.set(opt.value, opt.label);
    }
    if (!map.has(scheduleTimezone)) {
      map.set(scheduleTimezone, scheduleTimezone);
    }
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [scheduleTimezone]);

  const [pendingFiles, setPendingFiles] = useState<LocalChannelPendingFile[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [mentionAll, setMentionAll] = useState<boolean>(Boolean(editingPost?.mentionAll));
  const [mentionedIds, setMentionedIds] = useState<string[]>(editingPost?.mentionedAccountIds ?? []);
  const [mentionMatch, setMentionMatch] = useState<MentionMatch | null>(null);
  const [activeMentionIndex, setActiveMentionIndex] = useState(0);

  const contentRef = useRef<ChannelRichTextEditorHandle | null>(null);
  const emojiTriggerRef = useRef<HTMLButtonElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const objectUrlsRef = useRef<Set<string>>(new Set());

  const hasExistingMediaOrShare = Boolean(
    editingPost && ((editingPost.attachments && editingPost.attachments.length > 0) || editingPost.sharedPost),
  );
  const contentOptional = (isCreateMode && pendingFiles.length > 0) || hasExistingMediaOrShare;
  const busy = submitting || uploadingFiles;

  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
      urls.clear();
    };
  }, []);

  const memberNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of members) {
      map.set(m.accountId, m.displayName?.trim() || m.accountId.slice(0, 8));
    }
    return map;
  }, [members]);

  const initialMentionLabels = useMemo(() => {
    const labels: string[] = [];
    if (editingPost?.mentionAll) labels.push("@all");
    for (const accountId of editingPost?.mentionedAccountIds ?? []) {
      const label = memberNameById.get(accountId);
      if (label) labels.push(`@${label}`);
    }
    return labels;
  }, [editingPost, memberNameById]);

  const mentionCandidates = useMemo<MentionCandidate[]>(() => {
    if (!mentionMatch) return [];
    const query = mentionMatch.query.trim().toLowerCase();
    const list: MentionCandidate[] = [];
    if (!query || "all".includes(query) || "everyone".includes(query)) {
      list.push({
        kind: "all",
        key: "all",
        label: t("chat.channel.mentionAllLabel"),
        description: t("chat.channel.mentionAllDesc"),
      });
    }
    const matchingMembers = members
      .filter((m) => m.accountId !== currentUserAccountId)
      .filter((m) => {
        if (!query) return true;
        const name = (m.displayName?.trim() || m.accountId.slice(0, 8)).toLowerCase();
        return name.includes(query) || m.accountId.toLowerCase().includes(query);
      })
      .slice(0, 8);
    for (const member of matchingMembers) {
      list.push({
        kind: "member",
        key: member.accountId,
        label: member.displayName?.trim() || member.accountId.slice(0, 8),
        member,
      });
    }
    return list;
  }, [currentUserAccountId, members, mentionMatch, t]);

  const handleInsertEmoji = (emoji: string) => {
    contentRef.current?.insertText(emoji);
  };

  const handleTriggerMentionButton = () => {
    const needsLeadingSpace = Boolean(content) && !/\s$/.test(content);
    contentRef.current?.insertText(needsLeadingSpace ? " @" : "@");
  };

  const applyMentionCandidate = (candidate: MentionCandidate) => {
    if (!mentionMatch) return;
    const mentionText = candidate.kind === "all" ? "@all" : `@${candidate.label}`;
    const charsToDelete = mentionMatch.end - mentionMatch.start;
    if (candidate.kind === "all") {
      setMentionAll(true);
    } else {
      setMentionedIds((prev) =>
        prev.includes(candidate.member.accountId) ? prev : [...prev, candidate.member.accountId],
      );
    }
    setMentionMatch(null);
    setActiveMentionIndex(0);
    contentRef.current?.insertMentionBeforeCaret(charsToDelete, mentionText);
  };

  const handleCaretMentionQuery = (textBeforeCaret: string | null) => {
    if (textBeforeCaret === null) {
      setMentionMatch(null);
      return;
    }
    const nextMatch = findActiveMentionMatch(textBeforeCaret, textBeforeCaret.length);
    setMentionMatch(nextMatch);
    setActiveMentionIndex(0);
  };

  const addSelectedFiles = (rawFiles: File[]) => {
    if (!isCreateMode || rawFiles.length === 0) return;
    if (pendingFiles.length + rawFiles.length > CHAT_MAX_CHANNEL_POST_ATTACHMENTS) {
      setLocalError(t("chat.channel.errAttachmentQuota"));
      return;
    }
    const accepted: LocalChannelPendingFile[] = [];
    for (const file of rawFiles) {
      try {
        const mediaKind = classifyChatAttachmentFile(file);
        const previewUrl = mediaKind === "IMAGE" ? URL.createObjectURL(file) : null;
        if (previewUrl) {
          objectUrlsRef.current.add(previewUrl);
        }
        accepted.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
          file,
          mediaKind,
          previewUrl,
        });
      } catch (err) {
        for (const item of accepted) {
          if (item.previewUrl) {
            URL.revokeObjectURL(item.previewUrl);
            objectUrlsRef.current.delete(item.previewUrl);
          }
        }
        const errCode =
          typeof err === "object" && err !== null && "errorCode" in err
            ? (err as { errorCode?: string }).errorCode
            : undefined;
        setLocalError(
          errCode === "ATTACHMENT_TYPE_NOT_ALLOWED"
            ? t("chat.channel.errAttachmentType")
            : t("chat.channel.errAttachmentQuota"),
        );
        return;
      }
    }
    setLocalError(null);
    setPendingFiles((prev) => [...prev, ...accepted]);
  };

  const removePendingFile = (id: string) => {
    setPendingFiles((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
        objectUrlsRef.current.delete(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  const submitPost = async (targetMode: "PRIMARY" | "DRAFT") => {
    if (busy) return;
    const trimmedTitle = title.trim();
    if (countUnicodeCodePoints(trimmedTitle) > 200) {
      setLocalError(t("chat.channel.errPostTitleMax"));
      return;
    }
    const trimmedContent = content.trim();
    if (!trimmedContent && !contentOptional) {
      setLocalError(t("chat.channel.errPostContentRequired"));
      return;
    }
    if (countUnicodeCodePoints(trimmedContent) > 5000) {
      setLocalError(t("chat.channel.errPostContentMax"));
      return;
    }

    let scheduledIso: string | null = null;
    if (isUnpublishedMode && targetMode === "PRIMARY" && scheduleEnabled) {
      const parsed = scheduleLocalValue ? new Date(scheduleLocalValue) : null;
      if (!parsed || Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
        setLocalError(t("chat.channel.errInvalidScheduleTime"));
        return;
      }
      scheduledIso = parsed.toISOString();
    }
    setLocalError(null);

    let uploadedAttachmentIds: string[] = [];
    if (isCreateMode && pendingFiles.length > 0) {
      if (!roomId) {
        setLocalError(t("chat.channel.errAttachmentUpload"));
        return;
      }
      setUploadingFiles(true);
      try {
        const results = await Promise.allSettled(
          pendingFiles.map((item) => uploadChatAttachment(roomId, item.file)),
        );
        const succeeded: string[] = [];
        for (const result of results) {
          if (result.status === "fulfilled") {
            succeeded.push(result.value.attachmentId);
          }
        }
        uploadedAttachmentIds = succeeded;
        if (succeeded.length !== pendingFiles.length) {
          await Promise.allSettled(
            succeeded.map((attId) => deletePendingAttachment(roomId, attId)),
          );
          setLocalError(t("chat.channel.errAttachmentUpload"));
          return;
        }
      } catch {
        setLocalError(t("chat.channel.errAttachmentUpload"));
        return;
      } finally {
        setUploadingFiles(false);
      }
    }

    const publicationStatus: SaveChannelPostInput["publicationStatus"] =
      !isUnpublishedMode
        ? undefined
        : targetMode === "DRAFT"
          ? "DRAFT"
          : scheduleEnabled
            ? "SCHEDULED"
            : isCreateMode
              ? "PUBLISHED"
              : "DRAFT";

    try {
      await onSubmit({
        title: trimmedTitle || undefined,
        postCategory: category,
        content: trimmedContent,
        contentHtml: contentHtml.trim() || null,
        attachmentIds: uploadedAttachmentIds.length > 0 ? uploadedAttachmentIds : undefined,
        mentionedAccountIds: mentionedIds,
        mentionAll,
        publicationStatus,
        scheduledAt: scheduledIso,
        scheduleTimezone: isUnpublishedMode ? scheduleTimezone : undefined,
      });
    } catch (submitErr) {
      if (roomId && uploadedAttachmentIds.length > 0) {
        await Promise.allSettled(
          uploadedAttachmentIds.map((attId) => deletePendingAttachment(roomId, attId)),
        );
      }
      if (!error && submitErr instanceof Error && submitErr.message) {
        setLocalError(submitErr.message);
      }
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    await submitPost("PRIMARY");
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
      <div>
        <span className="mb-1.5 block text-sm font-semibold text-primary">
          {t("chat.channel.postCategoryLabel")}
        </span>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { value: "GENERAL", label: t("chat.channel.catGeneralLabel") },
              { value: "ANNOUNCEMENT", label: t("chat.channel.catAnnouncementLabel") },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              disabled={busy}
              onClick={() => setCategory(option.value)}
              className={
                category === option.value
                  ? "focus-ring rounded-control border border-brand bg-brand-soft px-3 py-2 text-xs font-semibold text-brand-strong"
                  : "focus-ring rounded-control border border-default bg-surface px-3 py-2 text-xs font-medium text-secondary hover:bg-subtle hover:text-primary"
              }
              aria-pressed={category === option.value}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label htmlFor="post-title-input" className="mb-1.5 block text-sm font-semibold text-primary">
          {t("chat.channel.postTitleLabel")}
        </label>
        <Input
          id="post-title-input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={t("chat.channel.postTitlePlaceholder")}
          disabled={busy}
          autoFocus
        />
        <p className="mt-1 text-xs text-secondary">
          {t("chat.channel.charsCount200").replace("{count}", String(countUnicodeCodePoints(title.trim())))}
        </p>
      </div>

      <div>
        <label htmlFor="post-content-input" className="mb-1.5 block text-sm font-semibold text-primary">
          {t("chat.channel.postContentLabel")}{" "}
          {!contentOptional ? <span className="text-danger">*</span> : null}
        </label>
        <div className="relative rounded-control border border-default bg-surface focus-within:border-brand">
          <ChannelRichTextEditor
            ref={contentRef}
            id="post-content-input"
            initialHtml={initialEditorHtml}
            initialMentionLabels={initialMentionLabels}
            placeholder={t("chat.channel.postContentPlaceholder")}
            disabled={busy}
            onChange={({ html, plainText }) => {
              setContentHtml(html);
              setContent(plainText);
            }}
            onCaretMentionQuery={handleCaretMentionQuery}
            onKeyDown={(e) => {
              if (mentionMatch && mentionCandidates.length > 0) {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActiveMentionIndex((idx) => (idx + 1) % mentionCandidates.length);
                  return;
                }
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActiveMentionIndex(
                    (idx) => (idx - 1 + mentionCandidates.length) % mentionCandidates.length,
                  );
                  return;
                }
                if (e.key === "Enter" || e.key === "Tab") {
                  e.preventDefault();
                  const chosen =
                    mentionCandidates[Math.min(activeMentionIndex, mentionCandidates.length - 1)];
                  if (chosen) applyMentionCandidate(chosen);
                  return;
                }
                if (e.key === "Escape") {
                  e.preventDefault();
                  setMentionMatch(null);
                  return;
                }
              }
            }}
            onPasteImages={(imageFiles) => {
              if (!isCreateMode || busy) return;
              addSelectedFiles(imageFiles);
            }}
          />

          {mentionMatch && mentionCandidates.length > 0 ? (
            <div
              role="listbox"
              aria-label={t("chat.channel.mentionBtnAria")}
              className="absolute bottom-full left-2 right-2 z-30 mb-1 max-h-56 overflow-y-auto rounded-card border border-default bg-surface p-1 shadow-elevated"
            >
              {mentionCandidates.map((candidate, index) => {
                const isActive = index === activeMentionIndex;
                return (
                  <button
                    key={candidate.key}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      applyMentionCandidate(candidate);
                    }}
                    className={cn(
                      "focus-ring flex w-full items-center gap-2.5 rounded-control px-2.5 py-2 text-left text-xs transition-colors",
                      isActive ? "bg-brand-soft text-brand-strong" : "text-primary hover:bg-subtle",
                    )}
                  >
                    {candidate.kind === "all" ? (
                      <>
                        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand text-on-brand">
                          <Users className="size-3.5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="font-bold">{candidate.label}</p>
                          <p className="truncate text-[11px] text-secondary">{candidate.description}</p>
                        </div>
                      </>
                    ) : (
                      <>
                        <Avatar
                          name={candidate.label}
                          avatarUrl={candidate.member.avatarUrl}
                          className="size-6 shrink-0"
                        />
                        <span className="truncate font-semibold">@{candidate.label}</span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          ) : null}

          {pendingFiles.length > 0 ? (
            <div className="flex flex-wrap gap-2 border-t border-default/60 bg-canvas/60 px-2.5 py-2">
              {pendingFiles.map((item) =>
                item.mediaKind === "IMAGE" && item.previewUrl ? (
                  <div
                    key={item.id}
                    className="group relative size-16 overflow-hidden rounded-control border border-default bg-surface"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      className="size-full object-cover"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => removePendingFile(item.id)}
                      aria-label={t("chat.channel.removeAttachmentAria").replace("{name}", item.file.name)}
                      title={t("chat.channel.removeAttachmentAria").replace("{name}", item.file.name)}
                      className="focus-ring absolute right-1 top-1 grid size-5 place-items-center rounded-full bg-black/70 text-white transition-colors hover:bg-black"
                    >
                      <X className="size-3" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <div
                    key={item.id}
                    className="inline-flex max-w-full items-center gap-2 rounded-control border border-default bg-surface px-2.5 py-1.5 text-xs"
                  >
                    <FileText className="size-3.5 shrink-0 text-brand" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="max-w-44 truncate font-medium text-primary">{item.file.name}</p>
                      <p className="text-[11px] text-secondary">
                        {formatAttachmentFileSize(item.file.size)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => removePendingFile(item.id)}
                      aria-label={t("chat.channel.removeAttachmentAria").replace("{name}", item.file.name)}
                      title={t("chat.channel.removeAttachmentAria").replace("{name}", item.file.name)}
                      className="focus-ring grid size-5 shrink-0 place-items-center rounded text-secondary hover:bg-subtle hover:text-primary"
                    >
                      <X className="size-3" aria-hidden="true" />
                    </button>
                  </div>
                ),
              )}
            </div>
          ) : null}

          <div className="relative flex items-center justify-between gap-2 border-t border-default/60 px-2.5 py-1.5">
            <div className="flex items-center gap-1">
              {isCreateMode ? (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept={ALLOWED_FILE_INPUT_ACCEPT}
                    className="hidden"
                    onChange={(e) => {
                      const picked = Array.from(e.target.files ?? []);
                      addSelectedFiles(picked);
                      e.target.value = "";
                    }}
                  />
                  <button
                    type="button"
                    disabled={busy || pendingFiles.length >= CHAT_MAX_CHANNEL_POST_ATTACHMENTS}
                    onClick={() => fileInputRef.current?.click()}
                    aria-label={t("chat.channel.attachBtnAria")}
                    title={t("chat.channel.attachBtnAria")}
                    className="focus-ring grid size-8 place-items-center rounded-control text-secondary transition-colors hover:bg-subtle hover:text-primary disabled:opacity-50"
                  >
                    <Paperclip className="size-4" aria-hidden="true" />
                  </button>
                </>
              ) : null}

              <button
                type="button"
                disabled={busy}
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleTriggerMentionButton}
                aria-label={t("chat.channel.mentionBtnAria")}
                title={t("chat.channel.mentionBtnAria")}
                className="focus-ring grid size-8 place-items-center rounded-control text-secondary transition-colors hover:bg-subtle hover:text-primary disabled:opacity-50"
              >
                <AtSign className="size-4" aria-hidden="true" />
              </button>

              <button
                ref={emojiTriggerRef}
                type="button"
                disabled={busy}
                onClick={() => setEmojiOpen((prev) => !prev)}
                aria-label={t("chat.channel.emojiBtnAria")}
                aria-expanded={emojiOpen}
                title={t("chat.channel.emojiBtnAria")}
                className={cn(
                  "focus-ring grid size-8 place-items-center rounded-control text-secondary transition-colors hover:bg-subtle hover:text-primary disabled:opacity-50",
                  emojiOpen && "bg-brand-soft text-brand-strong",
                )}
              >
                <Smile className="size-4" aria-hidden="true" />
              </button>
              <ChatEmojiPicker
                open={emojiOpen}
                triggerRef={emojiTriggerRef}
                onSelect={handleInsertEmoji}
                onClose={() => setEmojiOpen(false)}
              />
            </div>

            <span className="font-mono text-xs text-secondary">
              {t("chat.channel.charsCount5000").replace("{count}", String(countUnicodeCodePoints(content.trim())))}
            </span>
          </div>
        </div>

        {isCreateMode ? (
          <p className="mt-1 text-[11px] text-secondary">
            {t("chat.channel.attachmentsHint").replace("{count}", String(pendingFiles.length))}
          </p>
        ) : null}

        {mentionAll || mentionedIds.length > 0 ? (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-secondary">
              {t("chat.channel.mentionedHeading")}
            </span>
            {mentionAll ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand-strong">
                <span>@all</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setMentionAll(false)}
                  aria-label={t("chat.channel.removeMentionAria").replace("{name}", "@all")}
                  className="focus-ring rounded-full p-0.5 hover:bg-brand/20"
                >
                  <X className="size-3" aria-hidden="true" />
                </button>
              </span>
            ) : null}
            {mentionedIds.map((accountId) => {
              const name = memberNameById.get(accountId) ?? accountId.slice(0, 8);
              return (
                <span
                  key={accountId}
                  className="inline-flex items-center gap-1 rounded-full bg-subtle px-2 py-0.5 text-xs font-medium text-primary"
                >
                  <span>@{name}</span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      setMentionedIds((prev) => prev.filter((id) => id !== accountId))
                    }
                    aria-label={t("chat.channel.removeMentionAria").replace("{name}", name)}
                    className="focus-ring rounded-full p-0.5 text-secondary hover:bg-surface hover:text-primary"
                  >
                    <X className="size-3" aria-hidden="true" />
                  </button>
                </span>
              );
            })}
          </div>
        ) : null}
      </div>

      {isUnpublishedMode ? (
        <div className="rounded-control border border-default bg-canvas/70 p-3">
          <label className="flex cursor-pointer items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-sm font-semibold text-primary">
              <CalendarClock className="size-4 text-brand" aria-hidden="true" />
              <span>{t("chat.channel.scheduleToggleLabel")}</span>
            </span>
            <input
              type="checkbox"
              checked={scheduleEnabled}
              disabled={busy}
              onChange={(e) => setScheduleEnabled(e.target.checked)}
              className="focus-ring size-4 rounded border-default accent-brand"
            />
          </label>
          {scheduleEnabled ? (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="post-schedule-datetime" className="mb-1 block text-xs font-medium text-secondary">
                  {t("chat.channel.scheduleDateTimeLabel")}
                </label>
                <input
                  id="post-schedule-datetime"
                  type="datetime-local"
                  value={scheduleLocalValue}
                  disabled={busy}
                  onChange={(e) => setScheduleLocalValue(e.target.value)}
                  className="focus-ring h-9 w-full rounded-control border border-default bg-surface px-2.5 text-xs text-primary"
                />
              </div>
              <div>
                <label htmlFor="post-schedule-timezone" className="mb-1 block text-xs font-medium text-secondary">
                  {t("chat.channel.scheduleTimezoneLabel")}
                </label>
                <select
                  id="post-schedule-timezone"
                  value={scheduleTimezone}
                  disabled={busy}
                  onChange={(e) => setScheduleTimezone(e.target.value)}
                  className="focus-ring h-9 w-full rounded-control border border-default bg-surface px-2.5 text-xs text-primary"
                >
                  {timezoneOptions.map((tz) => (
                    <option key={tz.value} value={tz.value}>
                      {tz.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {uploadingFiles ? (
        <p className="text-xs font-medium text-brand-strong">
          {t("chat.channel.uploadingAttachments").replace("{count}", String(pendingFiles.length))}
        </p>
      ) : null}

      {localError || error ? (
        <div role="alert" className="rounded-control border border-danger bg-danger-soft px-3 py-2 text-sm text-danger-strong">
          {localError ?? error}
        </div>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>
          {t("chat.channel.cancelBtn")}
        </Button>
        {isUnpublishedMode ? (
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() => void submitPost("DRAFT")}
          >
            {t("chat.channel.saveDraftBtn")}
          </Button>
        ) : null}
        <Button type="submit" loading={busy}>
          {isUnpublishedMode && scheduleEnabled
            ? editingPost?.publicationStatus === "SCHEDULED"
              ? t("chat.channel.rescheduleBtn")
              : t("chat.channel.scheduleBtn")
            : editingPost
              ? t("chat.channel.saveChangesBtn")
              : t("chat.channel.publishBtn")}
        </Button>
      </div>
    </form>
  );
}

export function PostEditorDialog({
  open,
  roomId,
  members = [],
  currentUserAccountId = null,
  editingPost,
  initialScheduleOpen = false,
  submitting,
  error,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  roomId?: string | null;
  members?: ChatChannelMember[];
  currentUserAccountId?: string | null;
  editingPost: ChatChannelPost | null;
  initialScheduleOpen?: boolean;
  submitting: boolean;
  error: string | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: SaveChannelPostInput) => Promise<void>;
}) {
  const { t } = useI18n();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[min(38rem,calc(100vw-2rem))] overflow-y-auto">
        <DialogTitle>
          {editingPost ? t("chat.channel.editPostDialogTitle") : t("chat.channel.createPostDialogTitle")}
        </DialogTitle>
        <DialogDescription>
          {t("chat.channel.postEditorDialogDesc")}
        </DialogDescription>
        {open ? (
          <PostEditorForm
            key={`${editingPost?.postId ?? "new"}-${initialScheduleOpen ? "sched" : "edit"}`}
            roomId={roomId}
            members={members}
            currentUserAccountId={currentUserAccountId}
            editingPost={editingPost}
            initialScheduleOpen={initialScheduleOpen}
            submitting={submitting}
            error={error}
            onCancel={() => onOpenChange(false)}
            onSubmit={onSubmit}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export function PinnedPostsDialog({
  open,
  posts,
  loading,
  pinBusyPostId,
  canUnpin,
  onOpenChange,
  onUnpin,
  onJumpToPost,
}: {
  open: boolean;
  posts: ChatChannelPost[];
  loading: boolean;
  pinBusyPostId: string | null;
  canUnpin: (post: ChatChannelPost) => boolean;
  onOpenChange: (open: boolean) => void;
  onUnpin: (post: ChatChannelPost) => Promise<void>;
  onJumpToPost: (post: ChatChannelPost) => void;
}) {
  const { locale, t } = useI18n();
  const formatPinnedAt = (iso: string | null | undefined) => {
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
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] w-[min(36rem,calc(100vw-2rem))] overflow-y-auto">
        <DialogTitle className="flex items-center gap-2">
          <Pin className="size-4 text-brand" aria-hidden="true" />
          <span>{t("chat.channel.pinnedDialogTitle").replace("{count}", String(posts.length))}</span>
        </DialogTitle>
        <DialogDescription>{t("chat.channel.pinnedDialogDesc")}</DialogDescription>

        {loading ? (
          <div className="mt-4 space-y-2.5">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
        ) : posts.length === 0 ? (
          <div className="mt-4 rounded-card border border-dashed border-default bg-canvas px-4 py-8 text-center">
            <p className="text-sm font-semibold text-primary">{t("chat.channel.pinnedEmptyTitle")}</p>
            <p className="mt-1 text-xs text-secondary">{t("chat.channel.pinnedEmptyDesc")}</p>
          </div>
        ) : (
          <ul className="mt-4 space-y-2.5">
            {posts.map((post) => {
              const author = post.authorDisplayName?.trim() || t("chat.channel.unknownAuthor");
              const attachmentCount = post.attachments?.length ?? 0;
              const unpinnable = canUnpin(post);
              const busy = pinBusyPostId === post.postId;
              return (
                <li
                  key={post.postId}
                  className="rounded-card border border-default bg-canvas p-3.5 transition-colors hover:border-brand/40"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <Avatar name={author} avatarUrl={post.authorAvatarUrl} className="size-7 shrink-0" />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-primary">{author}</p>
                        <p className="text-[11px] text-secondary">
                          {formatPinnedAt(post.pinnedAt ?? post.createdAt)}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="subtle"
                        onClick={() => onJumpToPost(post)}
                      >
                        <span>{t("chat.channel.jumpToPostBtn")}</span>
                      </Button>
                      {unpinnable ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          loading={busy}
                          onClick={() => void onUnpin(post)}
                          aria-label={t("chat.channel.unpinPostAction")}
                          title={t("chat.channel.unpinPostAction")}
                        >
                          <PinOff className="size-3.5" aria-hidden="true" />
                        </Button>
                      ) : null}
                    </div>
                  </div>
                  {post.title ? (
                    <p className="mt-2 truncate text-sm font-bold text-primary">{post.title}</p>
                  ) : null}
                  {post.content ? (
                    <p className="mt-1 line-clamp-2 whitespace-pre-wrap text-xs text-secondary">
                      {post.content}
                    </p>
                  ) : null}
                  {attachmentCount > 0 ? (
                    <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-brand-strong">
                      <Paperclip className="size-3" aria-hidden="true" />
                      <span>
                        {t("chat.channel.attachmentCountPill").replace(
                          "{count}",
                          String(attachmentCount),
                        )}
                      </span>
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}

function AddChannelMemberForm({
  mode,
  members,
  existingAccountIds,
  submitting,
  error,
  onCancel,
  onSubmit,
}: {
  mode: ChannelScopeMode;
  members: SelectableAccount[];
  existingAccountIds: ReadonlySet<string>;
  submitting: boolean;
  error: string | null;
  onCancel: () => void;
  onSubmit: (accountIds: string[]) => Promise<void>;
}) {
  const { t } = useI18n();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [localError, setLocalError] = useState<string | null>(null);

  const effectiveSelectedIds = useMemo(
    () => selectedIds.filter((id) => !existingAccountIds.has(id)),
    [existingAccountIds, selectedIds],
  );

  const hasAvailableToAdd = useMemo(
    () => members.some((acc) => !existingAccountIds.has(acc.accountId)),
    [existingAccountIds, members],
  );

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const validIds = effectiveSelectedIds.filter((id) => UUID_REGEX.test(id));
    if (validIds.length === 0) {
      setLocalError(t("chat.channel.errSelectMember"));
      return;
    }
    setLocalError(null);
    await onSubmit(validIds);
  };

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-4">
      {mode === "project" ? (
        <div className="space-y-2">
          <ProjectMemberPicker
            members={members}
            existingAccountIds={existingAccountIds}
            selectedIds={effectiveSelectedIds}
            onChange={setSelectedIds}
            disabled={submitting}
            label={t("chat.channel.projectMembersLabel")}
            emptyMessage={t("chat.channel.pickerEmptyDefault")}
            autoFocusSearch
          />
          {members.length > 0 && !hasAvailableToAdd ? (
            <p className="text-xs text-secondary">
              {t("chat.channel.allProjectMembersJoined")}
            </p>
          ) : null}
        </div>
      ) : (
        <GlobalAccountSearchPicker
          excludedAccountIds={existingAccountIds}
          selectedIds={effectiveSelectedIds}
          onChange={setSelectedIds}
          disabled={submitting}
          label={t("chat.channel.goAccountsLabel")}
          autoFocusSearch
        />
      )}

      {localError || error ? (
        <div role="alert" className="rounded-control border border-danger bg-danger-soft px-3 py-2 text-sm text-danger-strong">
          {localError ?? error}
        </div>
      ) : null}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={submitting}>
          {t("chat.channel.cancelBtn")}
        </Button>
        <Button
          type="submit"
          loading={submitting}
          disabled={effectiveSelectedIds.length === 0}
        >
          {effectiveSelectedIds.length > 0
            ? t("chat.channel.addMembersCountBtn").replace("{count}", String(effectiveSelectedIds.length))
            : t("chat.channel.addMembersDefaultBtn")}
        </Button>
      </div>
    </form>
  );
}

export function AddChannelMemberDialog({
  open,
  mode,
  channel,
  availableAccounts,
  submitting,
  error,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  mode: ChannelScopeMode;
  channel: ChatChannelDetail | null;
  availableAccounts: SelectableAccount[];
  submitting: boolean;
  error: string | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (accountIds: string[]) => Promise<void>;
}) {
  const { t } = useI18n();
  const existingAccountIds = useMemo(
    () => new Set(channel?.members.map((m) => m.accountId) ?? []),
    [channel],
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[min(32rem,calc(100vw-2rem))] overflow-y-auto">
        <DialogTitle>
          {t("chat.channel.addMemberDialogTitle").replace("{name}", channel?.name ?? "")}
        </DialogTitle>
        <DialogDescription>
          {mode === "project"
            ? t("chat.channel.addMemberProjectDesc")
            : t("chat.channel.addMemberGlobalDesc")}
        </DialogDescription>
        {open ? (
          <AddChannelMemberForm
            mode={mode}
            members={availableAccounts}
            existingAccountIds={existingAccountIds}
            submitting={submitting}
            error={error}
            onCancel={() => onOpenChange(false)}
            onSubmit={onSubmit}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

interface ShareTargetOption {
  roomId: string;
  group: "channel" | "group" | "dm";
  label: string;
  subtitle: string;
  avatarUrl?: string | null;
  isSelfChat?: boolean;
}

export interface MultiSharePostInput {
  targetRoomIds: string[];
  comment?: string;
}

type ShareFilterTab = "all" | "channel" | "group" | "dm";

function SharePostForm({
  sourceChannelId,
  projectId,
  shareableChannels,
  submitting,
  error,
  onCancel,
  onSubmit,
}: {
  sourceChannelId: string | null;
  projectId?: string | null;
  shareableChannels: ChatChannelSummary[];
  submitting: boolean;
  error: string | null;
  onCancel: () => void;
  onSubmit: (input: MultiSharePostInput) => Promise<void>;
}) {
  const { t } = useI18n();
  const directory = useContext(ProjectDirectoryContext);
  const activeProjects = useMemo(() => directory?.projects ?? [], [directory?.projects]);
  const isProjectScoped = Boolean(projectId);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeFilter, setActiveFilter] = useState<ShareFilterTab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [comment, setComment] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [extraTargets, setExtraTargets] = useState<ShareTargetOption[]>([]);
  const [loadingTargets, setLoadingTargets] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const loadTargets = async () => {
      const options: ShareTargetOption[] = [];

      if (isProjectScoped && projectId) {
        try {
          const projectGroupsPage = await groupChatApi.listGroups(projectId, {
            archived: false,
            page: 0,
            size: 50,
          });
          if (cancelled) return;
          for (const gr of projectGroupsPage.items) {
            if (gr.archived) continue;
            options.push({
              roomId: gr.roomId,
              group: "group",
              label: gr.name,
              subtitle: t("chat.channel.shareProjectGroupSub"),
            });
          }
        } catch {
          // Keep available channels from props if groups fetch fails.
        }
        if (!cancelled) {
          setExtraTargets(options);
          setLoadingTargets(false);
        }
        return;
      }

      const [globalChannelsRes, globalGroupsRes, dmsRes, projectRoomsResults] =
        await Promise.all([
          channelApi.listChannels("global", null, false, 0, 50).catch(() => null),
          groupChatApi.listGroups(null, { archived: false, page: 0, size: 50 }).catch(() => null),
          chatApi.listDirectMessages(0, 50).catch(() => null),
          Promise.allSettled(
            activeProjects.map(async (proj) => {
              const [projChannels, projGroups] = await Promise.allSettled([
                channelApi.listChannels("project", proj.id, false, 0, 50),
                groupChatApi.listGroups(proj.id, { archived: false, page: 0, size: 50 }),
              ]);
              return { proj, projChannels, projGroups };
            }),
          ),
        ]);

      if (cancelled) return;

      if (globalChannelsRes) {
        for (const ch of globalChannelsRes.items) {
          if (ch.archived || ch.roomId === sourceChannelId) continue;
          options.push({
            roomId: ch.roomId,
            group: "channel",
            label: `#${ch.name}`,
            subtitle: t("chat.channel.globalType"),
          });
        }
      }
      if (globalGroupsRes) {
        for (const gr of globalGroupsRes.items) {
          if (gr.archived) continue;
          options.push({
            roomId: gr.roomId,
            group: "group",
            label: gr.name,
            subtitle: t("chat.channel.shareGlobalGroupSub"),
          });
        }
      }
      for (const projResult of projectRoomsResults) {
        if (projResult.status !== "fulfilled") continue;
        const { proj, projChannels, projGroups } = projResult.value;
        if (projChannels.status === "fulfilled") {
          for (const ch of projChannels.value.items) {
            if (ch.archived || ch.roomId === sourceChannelId) continue;
            options.push({
              roomId: ch.roomId,
              group: "channel",
              label: `#${ch.name}`,
              subtitle: ch.defaultChannel
                ? t("chat.channel.shareProjectDefaultSub").replace("{name}", proj.name)
                : t("chat.channel.shareProjectPrefix").replace("{name}", proj.name),
            });
          }
        }
        if (projGroups.status === "fulfilled") {
          for (const gr of projGroups.value.items) {
            if (gr.archived) continue;
            options.push({
              roomId: gr.roomId,
              group: "group",
              label: gr.name,
              subtitle: t("chat.channel.shareGroupProjectPrefix").replace("{name}", proj.name),
            });
          }
        }
      }
      if (dmsRes) {
        for (const dm of dmsRes.items) {
          const dmName = dm.isSelfChat
            ? t("chat.channel.shareSelfChatTitle")
            : dm.peerAccount?.displayName || dm.peerAccount?.email || t("chat.channel.unknownAuthor");
          options.push({
            roomId: dm.roomId,
            group: "dm",
            label: dmName,
            subtitle: dm.isSelfChat
              ? t("chat.channel.shareSelfChatSub")
              : dm.peerAccount?.email || t("chat.channel.shareDmSubFallback"),
            avatarUrl: dm.peerAccount?.avatarUrl,
            isSelfChat: dm.isSelfChat,
          });
        }
      }

      setExtraTargets(options);
      setLoadingTargets(false);
    };

    void loadTargets();
    return () => {
      cancelled = true;
    };
  }, [isProjectScoped, projectId, sourceChannelId, activeProjects, t]);

  const allTargets = useMemo(() => {
    const map = new Map<string, ShareTargetOption>();
    for (const ch of shareableChannels) {
      if (isProjectScoped && ch.projectId !== projectId) continue;
      map.set(ch.roomId, {
        roomId: ch.roomId,
        group: "channel",
        label: `#${ch.name}`,
        subtitle: ch.projectId
          ? ch.defaultChannel
            ? t("chat.channel.shareChannelDefaultSub")
            : t("chat.channel.shareChannelProjectSub")
          : t("chat.channel.globalType"),
      });
    }
    for (const item of extraTargets) {
      if (!map.has(item.roomId)) {
        map.set(item.roomId, item);
      }
    }
    return Array.from(map.values());
  }, [shareableChannels, extraTargets, isProjectScoped, projectId, t]);

  const targetById = useMemo(
    () => new Map(allTargets.map((item) => [item.roomId, item])),
    [allTargets],
  );

  const filteredTargets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allTargets.filter((item) => {
      if (activeFilter !== "all" && item.group !== activeFilter) return false;
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q)
      );
    });
  }, [allTargets, activeFilter, searchQuery]);

  const groupedTargets = useMemo(
    () =>
      (
        isProjectScoped
          ? [
              {
                key: "channel",
                title: t("chat.channel.shareSectionProjectChannel"),
                items: filteredTargets.filter((item) => item.group === "channel"),
              },
              {
                key: "group",
                title: t("chat.channel.shareSectionProjectGroup"),
                items: filteredTargets.filter((item) => item.group === "group"),
              },
            ]
          : [
              {
                key: "channel",
                title: t("chat.channel.shareSectionChannel"),
                items: filteredTargets.filter((item) => item.group === "channel"),
              },
              {
                key: "group",
                title: t("chat.channel.shareSectionGroup"),
                items: filteredTargets.filter((item) => item.group === "group"),
              },
              {
                key: "dm",
                title: t("chat.channel.shareSectionDm"),
                items: filteredTargets.filter((item) => item.group === "dm"),
              },
            ]
      ).filter((section) => section.items.length > 0),
    [filteredTargets, isProjectScoped, t],
  );

  const filterTabs: Array<{ key: ShareFilterTab; label: string; count: number }> = useMemo(() => {
    const base: Array<{ key: ShareFilterTab; label: string; count: number }> = [
      { key: "all", label: t("chat.channel.shareTabAll"), count: allTargets.length },
      {
        key: "channel",
        label: t("chat.channel.shareTabChannel"),
        count: allTargets.filter((item) => item.group === "channel").length,
      },
      {
        key: "group",
        label: t("chat.channel.shareTabGroup"),
        count: allTargets.filter((item) => item.group === "group").length,
      },
    ];
    if (!isProjectScoped) {
      base.push({
        key: "dm",
        label: t("chat.channel.shareTabDm"),
        count: allTargets.filter((item) => item.group === "dm").length,
      });
    }
    return base;
  }, [allTargets, isProjectScoped, t]);

  const toggleTarget = (roomId: string) => {
    if (submitting) return;
    setSelectedIds((prev) =>
      prev.includes(roomId) ? prev.filter((id) => id !== roomId) : [...prev, roomId],
    );
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const validIds = selectedIds.filter(
      (id) => UUID_REGEX.test(id) && id !== sourceChannelId,
    );
    if (validIds.length === 0) {
      setLocalError(t("chat.channel.shareErrNoTarget"));
      return;
    }
    const trimmedComment = comment.trim();
    if (countUnicodeCodePoints(trimmedComment) > 5000) {
      setLocalError(t("chat.channel.shareErrCommentMax"));
      return;
    }
    setLocalError(null);
    await onSubmit({
      targetRoomIds: validIds,
      comment: trimmedComment || undefined,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="mt-2.5 flex min-h-0 flex-1 flex-col gap-2.5">
      <div className="relative shrink-0">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-secondary"
          aria-hidden="true"
        />
        <Input
          id="share-room-search"
          aria-label={t("chat.channel.shareSearchAria")}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={
            isProjectScoped
              ? t("chat.channel.shareSearchProjectPlaceholder")
              : t("chat.channel.shareSearchGlobalPlaceholder")
          }
          className="pl-9 pr-8"
          disabled={submitting}
          autoFocus
        />
        {searchQuery ? (
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            aria-label={t("chat.channel.clearSearchAria")}
            className="focus-ring absolute right-2 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded text-secondary hover:bg-subtle hover:text-primary"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-1.5" role="tablist" aria-label={t("chat.channel.shareFilterAria")}>
        {filterTabs.map((tab) => {
          const active = activeFilter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveFilter(tab.key)}
              className={cn(
                "focus-ring inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold transition-colors",
                active
                  ? "bg-brand-soft text-brand-strong"
                  : "bg-subtle text-secondary hover:text-primary",
              )}
            >
              <span>{tab.label}</span>
              {tab.count > 0 ? <span className="text-[11px] opacity-75">{tab.count}</span> : null}
            </button>
          );
        })}
      </div>

      {selectedIds.length > 0 ? (
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 rounded-control bg-subtle/70 px-2.5 py-1.5">
          {selectedIds.map((id) => {
            const target = targetById.get(id);
            const display = target?.label ?? id.slice(0, 8);
            return (
              <span
                key={id}
                className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 text-xs font-medium text-brand-strong"
              >
                <span className="max-w-36 truncate">{display}</span>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => toggleTarget(id)}
                  aria-label={t("chat.channel.deselectAria").replace("{name}", display)}
                  className="focus-ring rounded-full p-0.5 hover:bg-brand/15"
                >
                  <X className="size-3" aria-hidden="true" />
                </button>
              </span>
            );
          })}
          {selectedIds.length > 1 ? (
            <button
              type="button"
              disabled={submitting}
              onClick={() => setSelectedIds([])}
              className="focus-ring ml-auto text-[11px] font-medium text-secondary hover:text-primary"
            >
              {t("chat.channel.clearAll")}
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="min-h-0 flex-1 overflow-y-auto rounded-card border border-default bg-surface">
        {loadingTargets && allTargets.length === 0 ? (
          <div className="space-y-2 p-2.5">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : groupedTargets.length === 0 ? (
          <p className="p-6 text-center text-xs text-secondary">
            {searchQuery.trim()
              ? t("chat.channel.shareNoMatch")
              : t("chat.channel.shareNoRoomsAvailable")}
          </p>
        ) : (
          groupedTargets.map((section) => (
            <div key={section.key} className="border-b border-default/60 last:border-b-0">
              {activeFilter === "all" ? (
                <p className="sticky top-0 z-10 border-b border-default/40 bg-subtle/90 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-secondary backdrop-blur-xs">
                  {section.title}
                </p>
              ) : null}
              <div className="divide-y divide-default/40">
                {section.items.map((item) => {
                  const selected = selectedIds.includes(item.roomId);
                  return (
                    <button
                      key={item.roomId}
                      type="button"
                      disabled={submitting}
                      onClick={() => toggleTarget(item.roomId)}
                      aria-pressed={selected}
                      className={cn(
                        "focus-ring flex w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-subtle",
                        selected && "bg-brand-soft/45",
                      )}
                    >
                      {item.group === "dm" ? (
                        item.isSelfChat ? (
                          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-strong">
                            <Bookmark className="size-4" aria-hidden="true" />
                          </span>
                        ) : (
                          <Avatar
                            name={item.label}
                            avatarUrl={item.avatarUrl}
                            className="size-8 shrink-0 text-xs"
                          />
                        )
                      ) : (
                        <span className="grid size-8 shrink-0 place-items-center rounded-control bg-brand-soft text-brand-strong">
                          {item.group === "channel" ? (
                            <Hash className="size-4" aria-hidden="true" />
                          ) : (
                            <Users className="size-4" aria-hidden="true" />
                          )}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-primary">{item.label}</p>
                        <p className="truncate text-xs text-secondary">{item.subtitle}</p>
                      </div>
                      <span
                        aria-hidden="true"
                        className={cn(
                          "grid size-5 shrink-0 place-items-center rounded border transition-colors",
                          selected
                            ? "border-brand bg-brand text-on-brand"
                            : "border-default bg-surface",
                        )}
                      >
                        {selected ? <Check className="size-3.5" /> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      <Textarea
        id="share-comment-input"
        aria-label={t("chat.channel.shareCommentAria")}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder={t("chat.channel.shareCommentPlaceholder")}
        rows={2}
        className="min-h-12 shrink-0 resize-none py-2"
        disabled={submitting}
      />

      {localError || error ? (
        <div role="alert" className="shrink-0 rounded-control border border-danger bg-danger-soft px-3 py-2 text-sm text-danger-strong">
          {localError ?? error}
        </div>
      ) : null}

      <div className="flex shrink-0 items-center justify-between gap-2 pt-0.5">
        <span className="text-xs text-secondary">
          {selectedIds.length > 0
            ? t("chat.channel.shareTargetsCount").replace("{count}", String(selectedIds.length))
            : ""}
        </span>
        <div className="flex items-center gap-2">
          <Button type="button" variant="secondary" onClick={onCancel} disabled={submitting}>
            {t("chat.channel.cancelBtn")}
          </Button>
          <Button type="submit" loading={submitting} disabled={selectedIds.length === 0}>
            {selectedIds.length > 0
              ? t("chat.channel.shareSubmitCount").replace("{count}", String(selectedIds.length))
              : t("chat.channel.shareSubmitDefault")}
          </Button>
        </div>
      </div>
    </form>
  );
}

export function SharePostDialog({
  open,
  sourceChannelId,
  projectId,
  post,
  availableChannels,
  submitting,
  error,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  sourceChannelId: string | null;
  projectId?: string | null;
  post: ChatChannelPost | null;
  availableChannels: ChatChannelSummary[];
  submitting: boolean;
  error: string | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: MultiSharePostInput) => Promise<void>;
}) {
  const { t } = useI18n();
  const shareableChannels = useMemo(
    () => availableChannels.filter((c) => !c.archived && c.roomId !== sourceChannelId),
    [availableChannels, sourceChannelId],
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[min(42rem,88vh)] w-[min(38rem,calc(100vw-2rem))] flex-col overflow-hidden p-5">
        <DialogTitle>{t("chat.channel.shareDialogTitle")}</DialogTitle>
        <DialogDescription className="sr-only">
          {t("chat.channel.shareDialogDesc")}
        </DialogDescription>

        {post ? (
          <div className="mt-2 flex shrink-0 items-center gap-2 rounded-control bg-subtle px-3 py-1.5 text-xs text-secondary">
            <Share2 className="size-3.5 shrink-0 text-brand" aria-hidden="true" />
            <span className="min-w-0 truncate font-medium text-primary">
              {post.title || post.content || t("chat.channel.sharePostFallback")}
            </span>
          </div>
        ) : null}

        {open ? (
          <SharePostForm
            sourceChannelId={sourceChannelId}
            projectId={projectId}
            shareableChannels={shareableChannels}
            submitting={submitting}
            error={error}
            onCancel={() => onOpenChange(false)}
            onSubmit={onSubmit}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export function ConfirmChannelActionDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  tone = "danger",
  submitting,
  error,
  onOpenChange,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: "danger" | "warning" | "primary";
  submitting: boolean;
  error?: string | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => Promise<void> | void;
}) {
  const { t } = useI18n();
  const iconWrapClass =
    tone === "primary"
      ? "bg-brand-soft text-brand-strong"
      : tone === "warning"
        ? "bg-warning-soft text-warning-strong"
        : "bg-danger-soft text-danger-strong";

  const Icon =
    tone === "primary" ? RotateCcw : tone === "warning" ? Archive : AlertTriangle;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!submitting) onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="w-[min(28rem,calc(100vw-2rem))]">
        <div className="flex items-start gap-3.5">
          <span
            className={`mt-0.5 inline-flex size-10 shrink-0 items-center justify-center rounded-full ${iconWrapClass}`}
          >
            <Icon className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription className="mt-1.5">{description}</DialogDescription>
          </div>
        </div>

        {error ? (
          <div
            role="alert"
            className="mt-4 rounded-control border border-danger bg-danger-soft px-3 py-2 text-sm text-danger-strong"
          >
            {error}
          </div>
        ) : null}

        <div className="mt-5 flex justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            {cancelLabel ?? t("chat.channel.cancelBtn")}
          </Button>
          <Button
            type="button"
            variant={tone === "primary" ? "primary" : "danger"}
            loading={submitting}
            onClick={() => void onConfirm()}
          >
            {confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
