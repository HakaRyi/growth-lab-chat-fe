"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Search, X } from "lucide-react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { Avatar } from "@/src/components/ui/avatar";
import { Badge } from "@/src/components/ui/badge";
import { Input } from "@/src/components/ui/input";
import { cn } from "@/src/lib/utils";

export interface SelectableAccount {
  accountId: string;
  displayName: string;
  email: string;
  avatarUrl?: string | null;
  roleLabel?: string;
}

const PREVIEW_LIMIT = 3;

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

function roleBadgeTone(role?: string): "brand" | "warning" | "neutral" {
  if (role === "OWNER") return "brand";
  if (role === "ADMIN") return "warning";
  return "neutral";
}

export function ProjectMemberPicker({
  members,
  existingAccountIds,
  selectedIds,
  onChange,
  disabled = false,
  label,
  emptyMessage,
  autoFocusSearch = false,
}: {
  members: SelectableAccount[];
  existingAccountIds?: ReadonlySet<string>;
  selectedIds: string[];
  onChange: (nextIds: string[]) => void;
  disabled?: boolean;
  label?: string;
  emptyMessage?: string;
  autoFocusSearch?: boolean;
}) {
  const { t } = useI18n();
  const [searchQuery, setSearchQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const resolvedEmptyMessage = emptyMessage ?? t("chat.channel.pickerEmptyDefault");

  const orderedMembers = useMemo(() => {
    if (!existingAccountIds || existingAccountIds.size === 0) {
      return members;
    }
    const available: SelectableAccount[] = [];
    const joined: SelectableAccount[] = [];
    for (const member of members) {
      if (existingAccountIds.has(member.accountId)) {
        joined.push(member);
      } else {
        available.push(member);
      }
    }
    return [...available, ...joined];
  }, [existingAccountIds, members]);

  const normalizedQuery = normalizeSearchText(searchQuery);
  const hasQuery = normalizedQuery.length > 0;

  const filteredMembers = useMemo(() => {
    if (!normalizedQuery) return orderedMembers;
    return orderedMembers.filter((acc) => {
      const nameMatch = normalizeSearchText(acc.displayName).includes(normalizedQuery);
      const emailMatch = normalizeSearchText(acc.email).includes(normalizedQuery);
      return nameMatch || emailMatch;
    });
  }, [normalizedQuery, orderedMembers]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedAccounts = useMemo(
    () => orderedMembers.filter((acc) => selectedSet.has(acc.accountId)),
    [orderedMembers, selectedSet],
  );

  const showScrollable = hasQuery || expanded;
  const visibleMembers = showScrollable
    ? filteredMembers
    : filteredMembers.slice(0, PREVIEW_LIMIT);
  const hiddenCount = Math.max(0, filteredMembers.length - PREVIEW_LIMIT);

  const toggleMember = (accountId: string) => {
    if (disabled || existingAccountIds?.has(accountId)) return;
    if (selectedSet.has(accountId)) {
      onChange(selectedIds.filter((id) => id !== accountId));
    } else {
      onChange([...selectedIds, accountId]);
    }
  };

  return (
    <div className="space-y-2.5">
      {label ? (
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-primary">
            {t("chat.channel.pickerSelectedCount")
              .replace("{label}", label)
              .replace("{count}", String(selectedIds.length))}
          </p>
          {selectedIds.length >= 2 && !disabled ? (
            <button
              type="button"
              onClick={() => onChange([])}
              className="focus-ring rounded-control px-1.5 py-0.5 text-xs font-medium text-secondary hover:bg-subtle hover:text-primary"
            >
              {t("chat.channel.clearAll")}
            </button>
          ) : null}
        </div>
      ) : null}

      {selectedAccounts.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 rounded-control border border-default bg-subtle/40 p-2">
          {selectedAccounts.map((acc) => (
            <span
              key={acc.accountId}
              className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-brand/30 bg-brand-soft py-0.5 pl-1 pr-1.5 text-xs font-medium text-brand-strong"
            >
              <Avatar
                name={acc.displayName}
                avatarUrl={acc.avatarUrl}
                className="size-5 text-[10px]"
              />
              <span className="max-w-36 truncate">{acc.displayName}</span>
              <button
                type="button"
                disabled={disabled}
                onClick={() => toggleMember(acc.accountId)}
                aria-label={t("chat.channel.deselectAria").replace("{name}", acc.displayName)}
                className="focus-ring rounded-full p-0.5 text-brand-strong/80 hover:bg-brand/15 hover:text-brand-strong disabled:opacity-50"
              >
                <X className="size-3" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      ) : null}

      {members.length > 0 ? (
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-secondary"
            aria-hidden="true"
          />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t("chat.channel.pickerSearchPlaceholder")}
            aria-label={t("chat.channel.pickerSearchAria")}
            disabled={disabled}
            autoFocus={autoFocusSearch}
            className="pl-9 pr-9"
          />
          {searchQuery ? (
            <button
              type="button"
              disabled={disabled}
              onClick={() => setSearchQuery("")}
              aria-label={t("chat.channel.clearSearchAria")}
              className="focus-ring absolute right-2 top-1/2 -translate-y-1/2 rounded-control p-1 text-secondary hover:bg-subtle hover:text-primary"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : null}

      {members.length === 0 ? (
        <p className="rounded-control border border-dashed border-default bg-canvas px-3 py-3 text-xs text-secondary">
          {resolvedEmptyMessage}
        </p>
      ) : filteredMembers.length === 0 ? (
        <div className="rounded-control border border-dashed border-default bg-canvas px-3 py-4 text-center text-xs text-secondary">
          {t("chat.channel.pickerNoMatch").replace("{query}", searchQuery.trim())}
        </div>
      ) : (
        <div className="overflow-hidden rounded-control border border-default bg-canvas">
          <div className={cn("space-y-1 p-1.5", showScrollable && "max-h-64 overflow-y-auto")}>
            {visibleMembers.map((acc) => {
              const alreadyJoined = existingAccountIds?.has(acc.accountId) ?? false;
              const isSelected = selectedSet.has(acc.accountId);
              const isRowDisabled = disabled || alreadyJoined;

              return (
                <label
                  key={acc.accountId}
                  className={cn(
                    "flex min-h-[52px] items-center justify-between gap-3 rounded-control border px-3 py-2 transition-colors",
                    isRowDisabled ? "cursor-not-allowed" : "cursor-pointer",
                    alreadyJoined
                      ? "border-transparent bg-subtle/50 opacity-65"
                      : isSelected
                        ? "border-brand/30 bg-brand-soft/60"
                        : "border-transparent hover:bg-subtle",
                  )}
                >
                  <span className="flex min-w-0 flex-1 items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      disabled={isRowDisabled}
                      onChange={() => toggleMember(acc.accountId)}
                      className="focus-ring size-4 shrink-0 accent-brand"
                    />
                    <Avatar
                      name={acc.displayName}
                      avatarUrl={acc.avatarUrl}
                      className="size-8 shrink-0"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-primary">
                        {acc.displayName}
                      </span>
                      <span className="block truncate text-xs text-secondary">
                        {acc.email || t("chat.channel.emailMissing")}
                      </span>
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {acc.roleLabel ? (
                      <Badge tone={roleBadgeTone(acc.roleLabel)}>{acc.roleLabel}</Badge>
                    ) : null}
                    {alreadyJoined ? <Badge tone="neutral">{t("chat.channel.alreadyJoined")}</Badge> : null}
                  </span>
                </label>
              );
            })}
          </div>

          {!hasQuery && hiddenCount > 0 ? (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="focus-ring flex w-full items-center justify-center gap-1.5 border-t border-default bg-surface/80 px-3 py-2 text-xs font-semibold text-brand-strong hover:bg-subtle"
            >
              {expanded ? (
                <>
                  <ChevronUp className="size-3.5" aria-hidden="true" />
                  {t("chat.channel.collapse")}
                </>
              ) : (
                <>
                  <ChevronDown className="size-3.5" aria-hidden="true" />
                  {t("chat.channel.showMoreMembers").replace("{count}", String(hiddenCount))}
                </>
              )}
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}
