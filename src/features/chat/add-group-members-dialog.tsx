"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Search, UserPlus } from "lucide-react";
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
import { Input } from "@/src/components/ui/input";
import { Skeleton } from "@/src/components/ui/skeleton";
import { cn } from "@/src/lib/utils";
import { chatApi } from "./chat-service";
import { groupChatApi } from "./group-chat-service";

interface SelectableGroupAccount {
  accountId: string;
  displayName: string;
  email: string | null;
  avatarUrl: string | null;
  roleLabel: string | null;
}

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

function roleBadgeTone(role?: string | null): "brand" | "warning" | "neutral" {
  if (role === "OWNER") return "brand";
  if (role === "ADMIN") return "warning";
  return "neutral";
}

function formatProjectRoleLabel(
  role: string,
  t: ReturnType<typeof useI18n>["t"],
): string {
  if (role === "OWNER") return t("chat.group.projectRoleOwner");
  if (role === "ADMIN") return t("chat.group.projectRoleAdmin");
  if (role === "MEMBER") return t("chat.group.projectRoleMember");
  return role;
}

export function AddGroupMembersDialog({
  open,
  projectId,
  groupName,
  existingAccountIds,
  onOpenChange,
  onAddMember,
}: {
  open: boolean;
  projectId: string | null;
  groupName: string;
  existingAccountIds: ReadonlySet<string>;
  onOpenChange: (open: boolean) => void;
  onAddMember: (accountId: string) => Promise<void>;
}) {
  const { t } = useI18n();
  const [searchQuery, setSearchQuery] = useState("");
  const [candidates, setCandidates] = useState<SelectableGroupAccount[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const trimmed = searchQuery.trim();
    const delayMs = projectId ? 0 : trimmed ? 220 : 0;

    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      setLoading(true);
      const loader: Promise<SelectableGroupAccount[]> = projectId
        ? groupChatApi.listProjectMembers(projectId).then((members) =>
            members
              .filter((m) => m.membershipStatus === "ACTIVE")
              .map((m) => ({
                accountId: m.accountId,
                displayName: m.displayName || m.email || t("chat.group.memberFallback"),
                email: m.email,
                avatarUrl: m.avatarUrl,
                roleLabel: m.roleCode,
              })),
          )
        : chatApi.searchDirectMessageCandidates(trimmed, 20).then((items) =>
            items.map((a) => ({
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
            setErrorMessage(null);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setErrorMessage(
              err instanceof Error ? err.message : t("chat.group.errorLoadMembers"),
            );
          }
        })
        .finally(() => {
          if (!cancelled) {
            setLoading(false);
          }
        });
    }, delayMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [open, projectId, searchQuery, t]);

  const orderedCandidates = useMemo(() => {
    const available: SelectableGroupAccount[] = [];
    const joined: SelectableGroupAccount[] = [];
    for (const candidate of candidates) {
      if (existingAccountIds.has(candidate.accountId)) {
        joined.push(candidate);
      } else {
        available.push(candidate);
      }
    }
    return [...available, ...joined];
  }, [candidates, existingAccountIds]);

  const normalizedQuery = normalizeSearchText(searchQuery);
  const filteredCandidates = useMemo(() => {
    if (!normalizedQuery || !projectId) return orderedCandidates;
    return orderedCandidates.filter((item) => {
      const nameMatch = normalizeSearchText(item.displayName).includes(normalizedQuery);
      const emailMatch = normalizeSearchText(item.email ?? "").includes(normalizedQuery);
      return nameMatch || emailMatch;
    });
  }, [normalizedQuery, orderedCandidates, projectId]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allProjectMembersJoined =
    Boolean(projectId) &&
    !loading &&
    candidates.length > 0 &&
    candidates.every((item) => existingAccountIds.has(item.accountId));

  function toggleSelection(accountId: string) {
    if (submitting || existingAccountIds.has(accountId)) return;
    setSelectedIds((current) =>
      current.includes(accountId)
        ? current.filter((id) => id !== accountId)
        : [...current, accountId],
    );
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen && !submitting) {
      setSearchQuery("");
      setSelectedIds([]);
      setErrorMessage(null);
    }
    if (!submitting) {
      onOpenChange(nextOpen);
    }
  }

  async function handleConfirmAdd() {
    if (selectedIds.length === 0 || submitting) return;
    setSubmitting(true);
    setErrorMessage(null);
    try {
      for (const accountId of selectedIds) {
        await onAddMember(accountId);
      }
      setSearchQuery("");
      setSelectedIds([]);
      onOpenChange(false);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : t("chat.group.errorAddMember"),
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90dvh] w-[min(34rem,calc(100vw-2rem))] overflow-y-auto">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-control bg-brand-soft text-brand-strong">
            <UserPlus className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <DialogTitle className="truncate">
              {t("chat.group.addModalTitlePrefix")} {groupName}
            </DialogTitle>
            <DialogDescription className="mt-0.5 text-xs text-secondary">
              {projectId
                ? t("chat.group.addModalProjectDesc")
                : t("chat.group.addModalGlobalDesc")}
            </DialogDescription>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold text-primary">
            <label htmlFor="add-group-members-search">
              {t("chat.group.addModalProjectMembersLabel")} ({selectedIds.length}{" "}
              {t("chat.group.selectedUnit")})
            </label>
          </div>

          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-secondary"
              aria-hidden="true"
            />
            <Input
              id="add-group-members-search"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t("chat.group.searchMembersPlaceholder")}
              className="pl-9"
            />
          </div>

          <div className="max-h-64 space-y-1 overflow-y-auto rounded-card border border-default bg-canvas p-1.5">
            {loading ? (
              <div className="space-y-1.5 p-1">
                <Skeleton className="h-11 w-full" />
                <Skeleton className="h-11 w-full" />
              </div>
            ) : filteredCandidates.length === 0 ? (
              <p className="py-5 text-center text-xs text-secondary">
                {t("chat.group.noAddCandidates")}
              </p>
            ) : (
              filteredCandidates.map((item) => {
                const alreadyJoined = existingAccountIds.has(item.accountId);
                const selected = selectedSet.has(item.accountId);
                return (
                  <button
                    key={item.accountId}
                    type="button"
                    disabled={alreadyJoined || submitting}
                    onClick={() => toggleSelection(item.accountId)}
                    className={cn(
                      "focus-ring flex w-full items-center gap-2.5 rounded-control px-2.5 py-2 text-left transition-colors",
                      alreadyJoined
                        ? "cursor-default opacity-65"
                        : selected
                          ? "bg-brand-soft text-brand-strong"
                          : "hover:bg-surface",
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-4 shrink-0 place-items-center rounded border",
                        alreadyJoined
                          ? "border-default bg-subtle"
                          : selected
                            ? "border-brand bg-brand text-on-brand"
                            : "border-default bg-surface",
                      )}
                    >
                      {selected ? <Check className="size-3" aria-hidden="true" /> : null}
                    </span>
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
                      <Badge tone={roleBadgeTone(item.roleLabel)}>
                        {formatProjectRoleLabel(item.roleLabel, t)}
                      </Badge>
                    ) : null}
                    {alreadyJoined ? (
                      <Badge tone="neutral">{t("chat.group.joinedBadge")}</Badge>
                    ) : null}
                  </button>
                );
              })
            )}
          </div>

          {allProjectMembersJoined ? (
            <p className="text-xs text-secondary">
              {t("chat.group.allProjectJoinedNote")}
            </p>
          ) : null}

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
              onClick={() => handleOpenChange(false)}
            >
              {t("chat.group.cancelShort")}
            </Button>
            <Button
              type="button"
              disabled={submitting || selectedIds.length === 0}
              onClick={() => void handleConfirmAdd()}
            >
              {submitting
                ? t("chat.group.addingBusy")
                : `${t("chat.group.addToGroupBtn")}${selectedIds.length > 0 ? ` (${selectedIds.length})` : ""}`}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
