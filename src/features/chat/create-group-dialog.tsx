"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Search, ShieldCheck, Users } from "lucide-react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { Avatar } from "@/src/components/ui/avatar";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/src/components/ui/dialog";
import { Input, Textarea } from "@/src/components/ui/input";
import { Skeleton } from "@/src/components/ui/skeleton";
import { useAuth } from "@/src/features/auth/auth-provider";
import { cn } from "@/src/lib/utils";
import { chatApi, generateClientMessageId } from "./chat-service";
import { groupChatApi, publishChatGroupsChanged } from "./group-chat-service";
import type { ChatAccountSummary } from "./types";

interface CandidateItem {
  accountId: string;
  displayName: string;
  email: string | null;
  avatarUrl: string | null;
  roleLabel?: string | null;
}

export function CreateGroupDialog({
  open,
  projectId,
  projectName,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  projectId: string | null;
  projectName?: string | null;
  onOpenChange: (open: boolean) => void;
  onCreated?: () => void;
}) {
  const router = useRouter();
  const { t } = useI18n();
  const { profile } = useAuth();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [requireApproval, setRequireApproval] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [candidates, setCandidates] = useState<CandidateItem[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    const trimmed = searchQuery.trim();
    const delayMs = projectId ? 0 : trimmed ? 250 : 0;

    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      setLoadingCandidates(true);
      const loader: Promise<CandidateItem[]> = projectId
        ? groupChatApi.listProjectMembers(projectId).then((members) =>
            members
              .filter(
                (m) =>
                  m.membershipStatus === "ACTIVE" &&
                  m.accountId !== profile?.accountId,
              )
              .map((m) => ({
                accountId: m.accountId,
                displayName: m.displayName || m.email || t("chat.group.memberFallback"),
                email: m.email,
                avatarUrl: m.avatarUrl,
                roleLabel: m.roleCode,
              })),
          )
        : chatApi.searchDirectMessageCandidates(trimmed, 20).then((items: ChatAccountSummary[]) =>
            items
              .filter((a) => a.accountId !== profile?.accountId)
              .map((a) => ({
                accountId: a.accountId,
                displayName: a.displayName || a.email,
                email: a.email,
                avatarUrl: a.avatarUrl,
                roleLabel: null,
              })),
          );

      void loader
        .then((items) => {
          if (!cancelled) {
            setCandidates(items);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setErrorMessage(
              err instanceof Error
                ? err.message
                : t("chat.group.errorLoadMembers"),
            );
          }
        })
        .finally(() => {
          if (!cancelled) {
            setLoadingCandidates(false);
          }
        });
    }, delayMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [open, projectId, searchQuery, profile?.accountId, t]);

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || !projectId) return candidates;
    return candidates.filter(
      (item) =>
        item.displayName.toLowerCase().includes(q) ||
        (item.email ?? "").toLowerCase().includes(q),
    );
  }, [candidates, projectId, searchQuery]);

  const totalMembers = 1 + selectedIds.length;
  const isMemberMinimumMet = totalMembers >= 3;
  const isNameValid = name.trim().length > 0 && name.trim().length <= 120;

  function toggleMember(accountId: string) {
    idempotencyKeyRef.current = null;
    setSelectedIds((current) =>
      current.includes(accountId)
        ? current.filter((id) => id !== accountId)
        : [...current, accountId],
    );
  }

  function resetState() {
    setName("");
    setDescription("");
    setRequireApproval(false);
    setSearchQuery("");
    setSelectedIds([]);
    setErrorMessage(null);
    idempotencyKeyRef.current = null;
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!isNameValid) {
      setErrorMessage(t("chat.group.errorNameLength"));
      return;
    }
    if (!isMemberMinimumMet) {
      setErrorMessage(t("chat.group.errorMinMembers"));
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = generateClientMessageId();
    }

    try {
      const created = await groupChatApi.createGroup(
        projectId,
        {
          name: name.trim(),
          description: description.trim() ? description.trim() : null,
          memberAccountIds: selectedIds,
          requireApproval,
        },
        idempotencyKeyRef.current,
      );
      publishChatGroupsChanged();
      onOpenChange(false);
      resetState();
      onCreated?.();
      const targetUrl = projectId
        ? `/projects/${encodeURIComponent(projectId)}/chat-groups/${encodeURIComponent(created.roomId)}`
        : `/chat/groups/${encodeURIComponent(created.roomId)}`;
      router.push(targetUrl);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : t("chat.group.errorCreateFailed"),
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) resetState();
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="max-h-[90dvh] w-[min(34rem,calc(100vw-2rem))] overflow-y-auto">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-control bg-brand-soft text-brand-strong">
            <Users className="size-5" aria-hidden="true" />
          </span>
          <div>
            <DialogTitle>
              {projectId
                ? t("chat.group.createProjectTitle")
                : t("chat.group.createGlobalTitle")}
            </DialogTitle>
            <DialogDescription className="mt-0.5 text-xs text-secondary">
              {projectId
                ? `${t("chat.group.projectPrefix")}: ${projectName || projectId} · ${t("chat.group.minMembersRule")}`
                : t("chat.group.globalSubtitle")}
            </DialogDescription>
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="create-group-name"
              className="mb-1.5 block text-xs font-semibold text-primary"
            >
              {t("chat.group.nameLabel")} <span className="text-danger">*</span>
            </label>
            <Input
              id="create-group-name"
              value={name}
              maxLength={120}
              onChange={(e) => {
                idempotencyKeyRef.current = null;
                setName(e.target.value);
              }}
              placeholder={t("chat.group.namePlaceholder")}
            />
          </div>

          <div>
            <label
              htmlFor="create-group-desc"
              className="mb-1.5 block text-xs font-semibold text-primary"
            >
              {t("chat.group.descLabel")}
            </label>
            <Textarea
              id="create-group-desc"
              rows={2}
              maxLength={500}
              value={description}
              onChange={(e) => {
                idempotencyKeyRef.current = null;
                setDescription(e.target.value);
              }}
              placeholder={t("chat.group.descPlaceholder")}
            />
          </div>

          <div className="flex items-center justify-between rounded-card border border-default bg-canvas px-3.5 py-2.5">
            <div className="pr-3">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                <ShieldCheck className="size-4 text-brand" aria-hidden="true" />
                {t("chat.group.approvalTitle")}
              </p>
              <p className="mt-0.5 text-[11px] text-secondary">
                {t("chat.group.approvalDesc")}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={requireApproval}
              onClick={() => setRequireApproval((v) => !v)}
              className={cn(
                "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors",
                requireApproval ? "bg-brand" : "bg-subtle border border-default",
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

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="create-group-member-search"
                className="text-xs font-semibold text-primary"
              >
                {t("chat.group.selectMembersLabel")} <span className="text-danger">*</span>
              </label>
              <Badge tone={isMemberMinimumMet ? "success" : "warning"}>
                {totalMembers}/3 {t("chat.group.minimum")} ({t("chat.group.youLower")} + {selectedIds.length})
              </Badge>
            </div>

            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-secondary"
                aria-hidden="true"
              />
              <Input
                id="create-group-member-search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t("chat.group.searchMembersPlaceholder")}
                className="pl-9"
              />
            </div>

            <div className="mt-2 max-h-52 space-y-1 overflow-y-auto rounded-card border border-default bg-canvas p-1.5">
              {loadingCandidates ? (
                <div className="space-y-1.5 p-1">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ) : filteredCandidates.length === 0 ? (
                <p className="py-4 text-center text-xs text-secondary">
                  {t("chat.group.noMatchingMembers")}
                </p>
              ) : (
                filteredCandidates.map((item) => {
                  const selected = selectedIds.includes(item.accountId);
                  return (
                    <button
                      key={item.accountId}
                      type="button"
                      onClick={() => toggleMember(item.accountId)}
                      className={cn(
                        "focus-ring flex w-full items-center gap-2.5 rounded-control px-2.5 py-2 text-left transition-colors",
                        selected
                          ? "bg-brand-soft text-brand-strong"
                          : "hover:bg-surface",
                      )}
                    >
                      <Avatar
                        name={item.displayName}
                        avatarUrl={item.avatarUrl}
                        className="size-8 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-primary">
                          {item.displayName}
                        </p>
                        {item.email ? (
                          <p className="truncate text-[11px] text-secondary">
                            {item.email}
                          </p>
                        ) : null}
                      </div>
                      {item.roleLabel ? (
                        <Badge tone="neutral">{item.roleLabel}</Badge>
                      ) : null}
                      <span
                        className={cn(
                          "grid size-5 shrink-0 place-items-center rounded border",
                          selected
                            ? "border-brand bg-brand text-on-brand"
                            : "border-default bg-surface",
                        )}
                      >
                        {selected ? <Check className="size-3.5" /> : null}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="rounded-control border border-danger bg-danger-soft px-3 py-2 text-xs text-danger-strong"
            >
              {errorMessage}
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-2 border-t border-default pt-3">
            <Button
              type="button"
              variant="secondary"
              disabled={submitting}
              onClick={() => onOpenChange(false)}
            >
              {t("chat.group.cancel")}
            </Button>
            <Button
              type="submit"
              disabled={submitting || !isNameValid || !isMemberMinimumMet}
            >
              {submitting ? t("chat.group.creating") : t("chat.group.createButton")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
