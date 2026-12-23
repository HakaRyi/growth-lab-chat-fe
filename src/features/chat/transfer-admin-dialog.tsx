"use client";

import { useState } from "react";
import { AlertTriangle, LogOut, ShieldCheck } from "lucide-react";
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
import { cn } from "@/src/lib/utils";
import type { ChatGroupMember } from "./group-types";

export function TransferAdminDialog({
  open,
  mode = "transfer-and-leave",
  groupName,
  totalMembers,
  candidates,
  onOpenChange,
  onConfirmTransferAndLeave,
}: {
  open: boolean;
  mode?: "transfer-and-leave" | "transfer-only";
  groupName: string;
  totalMembers: number;
  candidates: ChatGroupMember[];
  onOpenChange: (open: boolean) => void;
  onConfirmTransferAndLeave: (newAdminAccountId: string) => Promise<void>;
}) {
  const { t } = useI18n();
  const isTransferOnly = mode === "transfer-only";
  const [selectedId, setSelectedId] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const effectiveSelectedId = candidates.some((c) => c.accountId === selectedId)
    ? selectedId
    : candidates[0]?.accountId ?? "";

  async function handleConfirm() {
    if (!effectiveSelectedId) return;
    setSubmitting(true);
    setErrorMessage(null);
    try {
      await onConfirmTransferAndLeave(effectiveSelectedId);
      onOpenChange(false);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : t("chat.group.errorTransferAndLeave"),
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(32rem,calc(100vw-2rem))]">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-control bg-brand-soft text-brand-strong">
            <ShieldCheck className="size-5" aria-hidden="true" />
          </span>
          <div>
            <DialogTitle>
              {isTransferOnly
                ? t("chat.ops.transferOnlyTitle")
                : t("chat.group.transferTitle")}
            </DialogTitle>
            <DialogDescription className="mt-0.5 text-xs text-secondary">
              {groupName} · {totalMembers} {t("chat.group.membersCountUnit")}
            </DialogDescription>
          </div>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-secondary">
          {isTransferOnly ? (
            t("chat.ops.transferOnlyLead")
          ) : (
            <>
              {t("chat.group.transferLeadBefore")}{" "}
              <span className="font-semibold text-primary">{groupName}</span>
              {t("chat.group.transferLeadAfter")}
            </>
          )}
        </p>

        <div className="mt-3 max-h-60 space-y-2 overflow-y-auto pr-1">
          {candidates.map((member) => {
            const active = member.accountId === effectiveSelectedId;
            const label =
              member.displayName || member.accountId.slice(0, 8);
            return (
              <button
                key={member.accountId}
                type="button"
                onClick={() => setSelectedId(member.accountId)}
                className={cn(
                  "focus-ring flex w-full items-center gap-3 rounded-card border px-3 py-2.5 text-left transition-colors",
                  active
                    ? "border-brand bg-brand-soft/40"
                    : "border-default bg-surface hover:bg-subtle",
                )}
              >
                <span
                  className={cn(
                    "grid size-4 shrink-0 place-items-center rounded-full border",
                    active ? "border-brand bg-brand" : "border-default bg-surface",
                  )}
                >
                  {active ? (
                    <span className="size-1.5 rounded-full bg-surface" />
                  ) : null}
                </span>
                <Avatar
                  name={label}
                  avatarUrl={member.avatarUrl}
                  className="size-9 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-xs font-bold text-primary">
                      {label}
                    </p>
                    <span className="text-[10px] font-semibold uppercase text-secondary">
                      {member.roomRole}
                    </span>
                  </div>
                  <p className="truncate font-mono text-[11px] text-secondary">
                    {member.accountId.slice(0, 12)}...
                  </p>
                </div>
                {active ? <Badge tone="brand">{t("chat.group.successorBadge")}</Badge> : null}
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex items-start gap-2.5 rounded-card border border-warning/40 bg-warning-soft px-3 py-2.5 text-xs text-warning-strong">
          <AlertTriangle
            className="mt-0.5 size-4 shrink-0"
            aria-hidden="true"
          />
          <span>
            <strong className="font-semibold">{t("chat.group.transferWarningLabel")}</strong>{" "}
            {isTransferOnly
              ? t("chat.ops.transferOnlyWarning")
              : t("chat.group.transferWarningBody")}
          </span>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="mt-3 rounded-control border border-danger bg-danger-soft px-3 py-2 text-xs text-danger-strong"
          >
            {errorMessage}
          </div>
        ) : null}

        <div className="mt-4 flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            disabled={submitting}
            onClick={() => onOpenChange(false)}
          >
            {t("chat.group.cancel")}
          </Button>
          <Button
            type="button"
            variant={isTransferOnly ? "primary" : "danger"}
            disabled={submitting || !effectiveSelectedId}
            onClick={() => void handleConfirm()}
          >
            {isTransferOnly ? (
              <ShieldCheck className="size-4" aria-hidden="true" />
            ) : (
              <LogOut className="size-4" aria-hidden="true" />
            )}
            <span>
              {submitting
                ? t("chat.group.processing")
                : isTransferOnly
                  ? t("chat.ops.transferOnlyConfirm")
                  : t("chat.group.transferAndLeaveButton")}
            </span>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
