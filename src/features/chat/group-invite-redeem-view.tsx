"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Clock, Link2, ShieldCheck, Users } from "lucide-react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { useAuth } from "@/src/features/auth/auth-provider";
import type { TranslationKey } from "@/src/lib/i18n/messages";
import { ChatRequestError } from "./chat-service";
import { GroupAvatar } from "./group-avatar";
import { groupChatApi, publishChatGroupsChanged } from "./group-chat-service";
import type { ChatGroupInvitePreview } from "./group-types";

function mapInviteError(err: unknown, t: (key: TranslationKey) => string): string {
  if (err instanceof ChatRequestError) {
    if (err.status === 429 || err.errorCode === "RATE_LIMIT_EXCEEDED") {
      return t("chat.ops.inviteErrRateLimited");
    }
    switch (err.errorCode) {
      case "INVITE_LINK_EXPIRED":
        return t("chat.ops.inviteErrExpired");
      case "INVITE_LINK_REVOKED":
        return t("chat.ops.inviteErrRevoked");
      case "INVITE_LINK_EXHAUSTED":
        return t("chat.ops.inviteErrExhausted");
      case "INVITE_LINK_NOT_FOUND":
        return t("chat.ops.inviteErrNotFound");
      case "PROJECT_ACCESS_DENIED":
        return t("chat.ops.inviteErrProjectDenied");
      case "RESOURCE_NOT_FOUND":
        return t("chat.ops.inviteErrNotFound");
      default:
        return err.message;
    }
  }
  return t("chat.ops.inviteErrNotFound");
}

function buildGroupChatHref(projectId: string | null, roomId: string): string {
  return projectId
    ? `/projects/${encodeURIComponent(projectId)}/chat-groups/${encodeURIComponent(roomId)}`
    : `/chat/groups/${encodeURIComponent(roomId)}`;
}

export function GroupInviteRedeemView({ token }: { token: string }) {
  const router = useRouter();
  const { accessToken } = useAuth();
  const { locale, t } = useI18n();
  const [preview, setPreview] = useState<ChatGroupInvitePreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [joinedStatus, setJoinedStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!accessToken || !token) return;
    let cancelled = false;
    void Promise.resolve()
      .then(() => {
        if (!cancelled) {
          setLoading(true);
          setErrorMsg(null);
        }
        return groupChatApi.previewInviteByToken(token);
      })
      .then((data) => {
        if (!cancelled) {
          setPreview(data);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setPreview(null);
          setErrorMsg(mapInviteError(err, t));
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
  }, [accessToken, token, t]);

  async function handleJoin() {
    if (!preview || joining) return;
    setJoining(true);
    setErrorMsg(null);
    try {
      const member = await groupChatApi.redeemInviteByToken(token);
      publishChatGroupsChanged();
      if (member.status === "ACTIVE") {
        router.push(buildGroupChatHref(preview.projectId, preview.roomId));
        return;
      }
      setJoinedStatus(member.status);
    } catch (err) {
      setErrorMsg(mapInviteError(err, t));
    } finally {
      setJoining(false);
    }
  }

  const effectiveMembership = joinedStatus ?? preview?.membershipStatus ?? "NONE";
  const formattedExpiry = preview?.expiresAt
    ? new Intl.DateTimeFormat(locale === "en" ? "en-US" : "vi-VN", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(preview.expiresAt))
    : null;

  return (
    <div className="flex min-h-[70vh] items-center justify-center p-4">
      <div className="w-full max-w-md rounded-card border border-default bg-surface p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-secondary">
          <Link2 className="size-4 text-brand-strong" aria-hidden="true" />
          <span>{t("chat.ops.invitePageTitle")}</span>
        </div>

        {loading ? (
          <p className="py-8 text-center text-sm text-secondary">
            {t("chat.ops.invitePageLoading")}
          </p>
        ) : errorMsg && !preview ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-control border border-danger-strong/30 bg-danger-soft p-3 text-sm text-danger-strong">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              onClick={() => router.push("/chat")}
            >
              {t("chat.ops.invitePageBackToChat")}
            </Button>
          </div>
        ) : preview ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3.5">
              <GroupAvatar
                name={preview.name}
                avatarUrl={preview.avatarUrl}
                sizeClass="size-12"
                iconClass="size-6"
              />
              <div className="min-w-0 flex-1">
                <h1 className="truncate text-lg font-bold text-primary">
                  {preview.name}
                </h1>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-secondary">
                  <Users className="size-3.5" aria-hidden="true" />
                  <span>
                    {t("chat.ops.invitePageMembers").replace(
                      "{count}",
                      String(preview.activeMemberCount),
                    )}
                  </span>
                </p>
              </div>
            </div>

            {preview.description ? (
              <p className="rounded-control border border-default bg-canvas px-3 py-2 text-xs text-secondary">
                {preview.description}
              </p>
            ) : null}

            <div className="flex flex-wrap gap-2 text-[11px] text-secondary">
              {formattedExpiry ? (
                <Badge tone="neutral" className="inline-flex items-center gap-1">
                  <Clock className="size-3" aria-hidden="true" />
                  <span>{formattedExpiry}</span>
                </Badge>
              ) : null}
              {preview.maxUses != null ? (
                <Badge tone="neutral">
                  {t("chat.ops.inviteUsesCount")
                    .replace("{used}", String(preview.usedCount))
                    .replace("{max}", String(preview.maxUses))}
                </Badge>
              ) : null}
            </div>

            {preview.requireApproval ? (
              <div className="flex items-start gap-2 rounded-control border border-warning-strong/30 bg-warning-soft px-3 py-2 text-xs text-warning-strong">
                <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>{t("chat.ops.invitePageApprovalHint")}</span>
              </div>
            ) : null}

            {errorMsg ? (
              <div className="flex items-start gap-2 rounded-control border border-danger-strong/30 bg-danger-soft px-3 py-2 text-xs text-danger-strong">
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            ) : null}

            {effectiveMembership === "ACTIVE" ? (
              <Button
                type="button"
                className="w-full"
                onClick={() =>
                  router.push(buildGroupChatHref(preview.projectId, preview.roomId))
                }
              >
                {t("chat.ops.invitePageOpenGroup")}
              </Button>
            ) : effectiveMembership === "PENDING_APPROVAL" ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2 rounded-control border border-success-strong/30 bg-success-soft px-3 py-2 text-xs font-medium text-success-strong">
                  <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
                  <span>{t("chat.ops.invitePagePendingBadge")}</span>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full"
                  onClick={() => router.push("/chat")}
                >
                  {t("chat.ops.invitePageBackToChat")}
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                className="w-full"
                disabled={joining}
                onClick={() => void handleJoin()}
              >
                {joining
                  ? t("chat.ops.invitePageJoining")
                  : t("chat.ops.invitePageJoinBtn")}
              </Button>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
