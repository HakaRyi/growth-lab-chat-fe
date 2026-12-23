"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bookmark, Search, UserPlus } from "lucide-react";
import { useI18n } from "@/src/components/providers/i18n-provider";
import { Avatar } from "@/src/components/ui/avatar";
import { Button } from "@/src/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/src/components/ui/dialog";
import { Input } from "@/src/components/ui/input";
import { Skeleton } from "@/src/components/ui/skeleton";
import {
  chatApi,
  ChatRequestError,
  publishChatDmRoomsChanged,
} from "./chat-service";
import type { ChatAccountSummary } from "./types";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function NewDirectMessageDialog({
  open,
  onOpenChange,
  onRoomOpened,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRoomOpened?: () => void;
}) {
  const { t } = useI18n();
  const router = useRouter();

  const [candidates, setCandidates] = useState<ChatAccountSummary[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [uuidInput, setUuidInput] = useState("");
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    const trimmedQuery = searchQuery.trim();
    const delayMs = trimmedQuery ? 250 : 0;

    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      setLoadingCandidates(true);
      void chatApi
        .searchDirectMessageCandidates(trimmedQuery, 20)
        .then((items) => {
          if (!cancelled) {
            setCandidates(Array.isArray(items) ? items : []);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setCandidates([]);
            setErrorMessage(
              err instanceof Error ? err.message : t("chat.newDm.openError"),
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
  }, [open, searchQuery, t]);

  async function handleOpenChat(targetAccountId: string | null) {
    const actionKey = targetAccountId ?? "self";
    setSubmittingId(actionKey);
    setErrorMessage(null);
    try {
      const room = await chatApi.openOrCreateDirectMessage(targetAccountId);
      publishChatDmRoomsChanged();
      onOpenChange(false);
      onRoomOpened?.();
      router.push(`/chat/${encodeURIComponent(room.roomId)}`);
    } catch (err) {
      if (err instanceof ChatRequestError && err.status === 404) {
        setErrorMessage(t("chat.newDm.openError"));
      } else {
        setErrorMessage(
          err instanceof Error ? err.message : t("chat.newDm.openError"),
        );
      }
    } finally {
      setSubmittingId(null);
    }
  }

  function handleUuidSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = uuidInput.trim();
    if (!UUID_REGEX.test(trimmed)) {
      setErrorMessage(t("chat.newDm.uuidInvalid"));
      return;
    }
    void handleOpenChat(trimmed);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          setErrorMessage(null);
          setSearchQuery("");
        }
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogTitle>{t("chat.newDm.title")}</DialogTitle>
        <DialogDescription>{t("chat.newDm.description")}</DialogDescription>

        <div className="mt-4 space-y-4">
          <button
            type="button"
            disabled={submittingId !== null}
            onClick={() => void handleOpenChat(null)}
            className="focus-ring flex w-full items-center gap-3 rounded-card border border-default bg-canvas p-3 text-left transition-colors hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-strong">
              <Bookmark className="size-4" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-primary">
                {t("chat.newDm.selfChatButton")}
              </span>
              <span className="block truncate text-xs text-secondary">
                {t("chat.newDm.selfChatHint")}
              </span>
            </span>
          </button>

          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary">
              {t("chat.newDm.colleaguesHeading")}
            </p>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-secondary"
                aria-hidden="true"
              />
              <Input
                value={searchQuery}
                onChange={(event) => {
                  setSearchQuery(event.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder={t("chat.newDm.searchPlaceholder")}
                aria-label={t("chat.newDm.searchPlaceholder")}
                className="pl-9"
              />
            </div>

            <div className="mt-2 max-h-52 space-y-1 overflow-y-auto rounded-card border border-default bg-surface p-1.5">
              {loadingCandidates ? (
                <div className="space-y-1.5 p-1">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ) : candidates.length === 0 ? (
                <p className="px-3 py-4 text-center text-xs text-secondary">
                  {t("chat.newDm.noColleagues")}
                </p>
              ) : (
                candidates.map((person) => {
                  const label = person.displayName || person.email;
                  return (
                    <button
                      key={person.accountId}
                      type="button"
                      disabled={submittingId !== null}
                      onClick={() => void handleOpenChat(person.accountId)}
                      className="focus-ring flex w-full items-center gap-2.5 rounded-control px-2.5 py-2 text-left transition-colors hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Avatar
                        name={label}
                        avatarUrl={person.avatarUrl}
                        className="size-7 text-[11px]"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-primary">
                          {label}
                        </span>
                        <span className="block truncate text-xs text-secondary">
                          {person.email}
                        </span>
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <form
            onSubmit={handleUuidSubmit}
            className="border-t border-default pt-3"
          >
            <label
              htmlFor="new-dm-uuid-input"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-secondary"
            >
              {t("chat.newDm.uuidHeading")}
            </label>
            <div className="flex items-center gap-2">
              <Input
                id="new-dm-uuid-input"
                value={uuidInput}
                onChange={(event) => {
                  setUuidInput(event.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder={t("chat.newDm.uuidPlaceholder")}
                className="font-mono text-xs"
              />
              <Button
                type="submit"
                variant="secondary"
                loading={submittingId !== null && submittingId !== "self"}
                disabled={!uuidInput.trim() || submittingId !== null}
              >
                <UserPlus className="size-4" aria-hidden="true" />
                <span>{t("chat.newDm.uuidSubmit")}</span>
              </Button>
            </div>
          </form>

          {errorMessage ? (
            <p
              role="alert"
              className="rounded-control bg-danger-soft px-3 py-2 text-xs font-medium text-danger-strong"
            >
              {errorMessage}
            </p>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
