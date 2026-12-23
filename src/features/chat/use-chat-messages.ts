"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/src/features/auth/auth-provider";
import {
  presignAttachmentUpload,
  uploadFileToPresignedUrl,
} from "./chat-attachment-service";
import { revokePendingImagePreview } from "./chat-media-upload";
import { normalizeMessageReactionEmoji } from "./chat-reaction-picker";
import {
  chatApi,
  generateClientMessageId,
  publishChatDmRoomsChanged,
} from "./chat-service";
import type {
  ChatMessage,
  ChatMessageReactionChangedEvent,
  ChatMessageReactionCounts,
  ChatMessageReactionType,
  ChatMessageReplyPreview,
  LocalChatMessage,
  LocalPendingImageAttachment,
  SendChatMessageGifPayload,
} from "./types";

const MAX_REPLY_PREVIEW_CODE_POINTS = 160;

export function applyOptimisticReaction(
  currentCounts: ChatMessageReactionCounts | undefined,
  prevMine: ChatMessageReactionType | null | undefined,
  nextMine: ChatMessageReactionType | null,
): ChatMessageReactionCounts {
  const next: ChatMessageReactionCounts = { ...(currentCounts ?? {}) };
  if (prevMine) {
    const prevCount = next[prevMine] ?? 0;
    if (prevCount <= 1) {
      delete next[prevMine];
    } else {
      next[prevMine] = prevCount - 1;
    }
  }
  if (nextMine) {
    next[nextMine] = (next[nextMine] ?? 0) + 1;
  }
  return next;
}

export function truncateReplyPreview(content: string | null): string | null {
  if (!content) return null;
  const chars = Array.from(content);
  if (chars.length <= MAX_REPLY_PREVIEW_CODE_POINTS) {
    return content;
  }
  return `${chars.slice(0, MAX_REPLY_PREVIEW_CODE_POINTS).join("")}…`;
}

function syncReplyPreviews(
  list: LocalChatMessage[],
  updated: ChatMessage,
): LocalChatMessage[] {
  let changed = false;
  const next = list.map((item) => {
    if (item.replyTo?.messageId !== updated.messageId) {
      return item;
    }
    changed = true;
    return {
      ...item,
      replyTo: {
        ...item.replyTo,
        revoked: updated.revoked,
        contentPreview: updated.revoked
          ? null
          : (truncateReplyPreview(updated.content) ?? item.replyTo.contentPreview),
      },
    };
  });
  return changed ? next : list;
}

function removeAndMaskHiddenMessage(
  list: LocalChatMessage[],
  hiddenMessageId: string,
): LocalChatMessage[] {
  let changed = false;
  const remaining: LocalChatMessage[] = [];
  for (const chatMessage of list) {
    if (chatMessage.messageId === hiddenMessageId) {
      changed = true;
      continue;
    }
    if (chatMessage.replyTo?.messageId === hiddenMessageId) {
      changed = true;
      remaining.push({
        ...chatMessage,
        replyTo: {
          ...chatMessage.replyTo,
          hiddenForMe: true,
          contentPreview: null,
        },
      });
      continue;
    }
    remaining.push(chatMessage);
  }
  return changed ? remaining : list;
}

function mergeAndSortMessages(
  existing: LocalChatMessage[],
  incoming: ChatMessage[],
): LocalChatMessage[] {
  const byClientId = new Map<string, LocalChatMessage>();
  const byMessageId = new Map<string, LocalChatMessage>();

  for (const item of existing) {
    if (item.clientMessageId) {
      byClientId.set(item.clientMessageId, item);
    }
    if (item.messageId) {
      byMessageId.set(item.messageId, item);
    }
  }

  for (const serverMsg of incoming) {
    const normalized: LocalChatMessage = {
      ...serverMsg,
      deliveryStatus: "sent",
    };
    if (serverMsg.clientMessageId) {
      byClientId.set(serverMsg.clientMessageId, normalized);
    }
    byMessageId.set(serverMsg.messageId, normalized);
  }

  const deduped = new Map<string, LocalChatMessage>();
  for (const item of byMessageId.values()) {
    const key = item.clientMessageId || item.messageId;
    deduped.set(key, item);
  }
  for (const [clientKey, item] of byClientId.entries()) {
    if (!deduped.has(clientKey)) {
      deduped.set(clientKey, item);
    }
  }

  return Array.from(deduped.values()).sort((a, b) => {
    const aPending = a.seq <= 0;
    const bPending = b.seq <= 0;
    if (aPending !== bPending) return aPending ? 1 : -1;
    if (a.seq !== b.seq) return a.seq - b.seq;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export function useChatMessages(
  roomId: string,
  roomLastReadSeq?: number,
  options?: { realtimeConnected?: boolean },
) {
  const realtimeConnected = Boolean(options?.realtimeConnected);
  const { accessToken, profile } = useAuth();
  const [messages, setMessages] = useState<LocalChatMessage[]>([]);
  const [nextBeforeSeq, setNextBeforeSeq] = useState<number | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [loadOlderError, setLoadOlderError] = useState<unknown>(null);
  const [error, setError] = useState<unknown>(null);

  const lastConfirmedSeqRef = useRef<number>(0);
  const lastMarkedReadSeqRef = useRef<number>(roomLastReadSeq ?? 0);
  const roomLastReadSeqRef = useRef<number>(roomLastReadSeq ?? 0);

  useEffect(() => {
    if (typeof roomLastReadSeq === "number") {
      roomLastReadSeqRef.current = roomLastReadSeq;
      lastMarkedReadSeqRef.current = Math.max(
        lastMarkedReadSeqRef.current,
        roomLastReadSeq,
      );
    }
  }, [roomLastReadSeq]);

  const syncReadStateIfNeeded = useCallback(
    async (latestSeq: number) => {
      if (latestSeq <= 0 || latestSeq <= lastMarkedReadSeqRef.current) return;
      lastMarkedReadSeqRef.current = latestSeq;
      try {
        await chatApi.updateReadState(roomId, latestSeq);
        publishChatDmRoomsChanged();
      } catch {
        // Non-fatal: read state sync will retry on next message or manual action
      }
    },
    [roomId],
  );

  const loadInitial = useCallback(async () => {
    if (!accessToken || !roomId) return;
    setLoading(true);
    setError(null);
    setLoadOlderError(null);
    lastConfirmedSeqRef.current = 0;
    lastMarkedReadSeqRef.current = roomLastReadSeqRef.current;

    try {
      const page = await chatApi.getRoomMessages(roomId, { limit: 30 });
      const items = Array.isArray(page.items) ? page.items : [];
      const sorted = mergeAndSortMessages([], items);
      setMessages(sorted);
      setNextBeforeSeq(page.nextBeforeSeq ?? null);
      setHasMore(Boolean(page.hasMore));

      const maxSeq = sorted.reduce(
        (max, item) => (item.seq > max ? item.seq : max),
        0,
      );
      lastConfirmedSeqRef.current = maxSeq;
      void syncReadStateIfNeeded(maxSeq);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [accessToken, roomId, syncReadStateIfNeeded]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      setMessages([]);
      setNextBeforeSeq(null);
      setHasMore(false);
      setLoadOlderError(null);
      void loadInitial();
    });
    return () => {
      cancelled = true;
    };
  }, [loadInitial]);

  const syncNewer = useCallback(async () => {
    if (!accessToken || !roomId || loading) return;
    try {
      const afterSeq = lastConfirmedSeqRef.current;
      const page = await chatApi.getRoomMessages(
        roomId,
        afterSeq > 0 ? { afterSeq, limit: 50 } : { limit: 30 },
      );
      const items = Array.isArray(page.items) ? page.items : [];
      if (items.length === 0) return;

      setMessages((current) => mergeAndSortMessages(current, items));
      const maxSeq = items.reduce(
        (max, item) => (item.seq > max ? item.seq : max),
        lastConfirmedSeqRef.current,
      );
      if (maxSeq > lastConfirmedSeqRef.current) {
        lastConfirmedSeqRef.current = maxSeq;
        void syncReadStateIfNeeded(maxSeq);
      }
    } catch {
      // Background sync silently ignores transient network drops
    }
  }, [accessToken, roomId, loading, syncReadStateIfNeeded]);

  const prevRealtimeConnectedRef = useRef(false);

  const applyRealtimeMessage = useCallback(
    (incoming: ChatMessage, markReadIfVisible = false) => {
      if (!incoming?.messageId || typeof incoming.seq !== "number") return;
      const sanitized: ChatMessage = incoming.revoked
        ? { ...incoming, reactionCounts: {}, myReaction: null }
        : incoming;
      setMessages((current) =>
        syncReplyPreviews(mergeAndSortMessages(current, [sanitized]), sanitized),
      );
      if (incoming.seq > lastConfirmedSeqRef.current) {
        lastConfirmedSeqRef.current = incoming.seq;
      }
      if (markReadIfVisible && document.visibilityState === "visible") {
        void syncReadStateIfNeeded(incoming.seq);
      }
      if (
        incoming.sharedPostId &&
        !incoming.sharedPost &&
        !incoming.revoked &&
        accessToken &&
        roomId
      ) {
        void chatApi
          .getRoomMessages(
            roomId,
            incoming.seq > 1 ? { afterSeq: incoming.seq - 1, limit: 20 } : { limit: 20 },
          )
          .then((page) => {
            const items = Array.isArray(page.items) ? page.items : [];
            if (items.length > 0) {
              setMessages((current) => mergeAndSortMessages(current, items));
            }
          })
          .catch(() => undefined);
      }
    },
    [accessToken, roomId, syncReadStateIfNeeded],
  );

  const applyRealtimeReaction = useCallback(
    (event: ChatMessageReactionChangedEvent) => {
      if (!event?.messageId) return;
      const isSelf = Boolean(
        profile?.accountId && event.actorAccountId === profile.accountId,
      );
      setMessages((current) =>
        current.map((item) => {
          if (item.messageId !== event.messageId || item.revoked) {
            return item;
          }
          return {
            ...item,
            reactionCounts: event.reactionCounts ?? {},
            myReaction: isSelf ? event.reactionType : (item.myReaction ?? null),
          };
        }),
      );
    },
    [profile?.accountId],
  );

  useEffect(() => {
    const wasConnected = prevRealtimeConnectedRef.current;
    prevRealtimeConnectedRef.current = realtimeConnected;
    if (!wasConnected && realtimeConnected) {
      void syncNewer();
    }
  }, [realtimeConnected, syncNewer]);

  useEffect(() => {
    if (!accessToken || !roomId) return;

    const intervalId = realtimeConnected
      ? null
      : window.setInterval(() => {
          if (document.visibilityState === "visible") {
            void syncNewer();
          }
        }, 5_000);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        if (!realtimeConnected) {
          void syncNewer();
        } else if (lastConfirmedSeqRef.current > lastMarkedReadSeqRef.current) {
          void syncReadStateIfNeeded(lastConfirmedSeqRef.current);
        }
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId);
      }
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [accessToken, roomId, realtimeConnected, syncNewer, syncReadStateIfNeeded]);

  const loadOlder = useCallback(async (): Promise<ChatMessage[]> => {
    if (!hasMore || nextBeforeSeq === null || loadingOlder) return [];
    setLoadingOlder(true);
    setLoadOlderError(null);
    try {
      const page = await chatApi.getRoomMessages(roomId, {
        beforeSeq: nextBeforeSeq,
        limit: 30,
      });
      const items = Array.isArray(page.items) ? page.items : [];
      setMessages((current) => mergeAndSortMessages(current, items));
      setNextBeforeSeq(page.nextBeforeSeq ?? null);
      setHasMore(Boolean(page.hasMore));
      return items;
    } catch (err) {
      setLoadOlderError(err);
      return [];
    } finally {
      setLoadingOlder(false);
    }
  }, [roomId, hasMore, nextBeforeSeq, loadingOlder]);

  const sendMessage = useCallback(
    async (
      rawContent: string,
      existingClientMessageId?: string,
      replyTarget?: ChatMessageReplyPreview | null,
      pendingImages?: LocalPendingImageAttachment[],
      mentions?: {
        mentionedAccountIds?: string[];
        mentionAll?: boolean;
      },
    ) => {
      const content = rawContent.trim();
      const attachmentsToUpload = pendingImages ?? [];
      if ((!content && attachmentsToUpload.length === 0) || !profile?.accountId) {
        return;
      }

      const clientMessageId =
        existingClientMessageId ?? generateClientMessageId();
      const nowIso = new Date().toISOString();
      const normalizedMentionedIds =
        mentions?.mentionedAccountIds && mentions.mentionedAccountIds.length > 0
          ? Array.from(new Set(mentions.mentionedAccountIds))
          : undefined;
      const mentionAll = Boolean(mentions?.mentionAll);

      const optimistic: LocalChatMessage = {
        messageId: `local-${clientMessageId}`,
        roomId,
        projectId: null,
        senderAccountId: profile.accountId,
        senderDisplayName: profile.displayName,
        senderAvatarUrl: profile.avatarUrl,
        seq: -Date.now(),
        clientMessageId,
        title: null,
        postCategory: null,
        content: content || null,
        revoked: false,
        editedAt: null,
        revokedAt: null,
        revokedBy: null,
        createdAt: nowIso,
        replyTo: replyTarget ?? null,
        mentionedAccountIds: normalizedMentionedIds,
        mentionAll: mentionAll || undefined,
        deliveryStatus: "sending",
        localAttachments:
          attachmentsToUpload.length > 0 ? attachmentsToUpload : undefined,
      };

      setMessages((current) => {
        const filtered = current.filter(
          (item) => item.clientMessageId !== clientMessageId,
        );
        return [...filtered, optimistic];
      });

      try {
        const uploadedAttachmentIds: string[] = [];
        for (const pendingImage of attachmentsToUpload) {
          if (pendingImage.uploadedAttachmentId) {
            uploadedAttachmentIds.push(pendingImage.uploadedAttachmentId);
            continue;
          }
          const presignResponse = await presignAttachmentUpload(roomId, {
            originalFilename: pendingImage.originalFilename,
            contentType: pendingImage.contentType,
            sizeBytes: pendingImage.sizeBytes,
          });
          await uploadFileToPresignedUrl(
            presignResponse.uploadUrl,
            pendingImage.file,
            pendingImage.contentType,
          );
          pendingImage.uploadedAttachmentId = presignResponse.attachmentId;
          uploadedAttachmentIds.push(presignResponse.attachmentId);
        }

        const saved = await chatApi.sendRoomMessage(roomId, {
          clientMessageId,
          content: content || null,
          replyToMessageId: replyTarget?.messageId ?? null,
          attachmentIds:
            uploadedAttachmentIds.length > 0 ? uploadedAttachmentIds : undefined,
          mentionedAccountIds: normalizedMentionedIds,
          mentionAll: mentionAll || undefined,
        });
        for (const pendingImage of attachmentsToUpload) {
          revokePendingImagePreview(pendingImage);
        }
        setMessages((current) => {
          const withoutOptimistic = current.filter(
            (item) => item.clientMessageId !== clientMessageId,
          );
          return mergeAndSortMessages(withoutOptimistic, [saved]);
        });
        if (saved.seq > lastConfirmedSeqRef.current) {
          lastConfirmedSeqRef.current = saved.seq;
        }
        await syncReadStateIfNeeded(saved.seq);
        publishChatDmRoomsChanged();
      } catch (err) {
        setMessages((current) =>
          current.map((item) =>
            item.clientMessageId === clientMessageId
              ? {
                  ...item,
                  deliveryStatus: "failed",
                  errorMessage:
                    err instanceof Error ? err.message : undefined,
                }
              : item,
          ),
        );
      }
    },
    [roomId, profile, syncReadStateIfNeeded],
  );

  const sendGifMessage = useCallback(
    async (
      gifPayload: SendChatMessageGifPayload,
      replyTarget?: ChatMessageReplyPreview | null,
      existingClientMessageId?: string,
    ) => {
      if (!profile?.accountId) {
        return;
      }

      const clientMessageId =
        existingClientMessageId ?? generateClientMessageId();
      const nowIso = new Date().toISOString();

      const optimistic: LocalChatMessage = {
        messageId: `local-${clientMessageId}`,
        roomId,
        projectId: null,
        senderAccountId: profile.accountId,
        senderDisplayName: profile.displayName,
        senderAvatarUrl: profile.avatarUrl,
        seq: -Date.now(),
        clientMessageId,
        title: null,
        postCategory: null,
        content: null,
        revoked: false,
        editedAt: null,
        revokedAt: null,
        revokedBy: null,
        createdAt: nowIso,
        replyTo: replyTarget ?? null,
        gif: {
          provider: "GIPHY",
          gifId: gifPayload.gifId,
          title: gifPayload.title,
          url: gifPayload.url,
          previewUrl: gifPayload.previewUrl,
          width: gifPayload.width,
          height: gifPayload.height,
        },
        deliveryStatus: "sending",
      };

      setMessages((current) => {
        const filtered = current.filter(
          (item) => item.clientMessageId !== clientMessageId,
        );
        return [...filtered, optimistic];
      });

      try {
        const savedMessage = await chatApi.sendRoomMessage(roomId, {
          clientMessageId,
          content: null,
          replyToMessageId: replyTarget?.messageId ?? null,
          gif: gifPayload,
        });
        setMessages((current) => {
          const withoutOptimistic = current.filter(
            (item) => item.clientMessageId !== clientMessageId,
          );
          return mergeAndSortMessages(withoutOptimistic, [savedMessage]);
        });
        if (savedMessage.seq > lastConfirmedSeqRef.current) {
          lastConfirmedSeqRef.current = savedMessage.seq;
        }
        await syncReadStateIfNeeded(savedMessage.seq);
        publishChatDmRoomsChanged();
      } catch (err) {
        setMessages((current) =>
          current.map((item) =>
            item.clientMessageId === clientMessageId
              ? {
                  ...item,
                  deliveryStatus: "failed",
                  errorMessage:
                    err instanceof Error ? err.message : undefined,
                }
              : item,
          ),
        );
      }
    },
    [roomId, profile, syncReadStateIfNeeded],
  );

  const retrySend = useCallback(
    async (clientMessageId: string) => {
      const target = messages.find(
        (item) => item.clientMessageId === clientMessageId,
      );
      if (!target) return;
      if (target.gif) {
        await sendGifMessage(
          {
            gifId: target.gif.gifId,
            title: target.gif.title,
            url: target.gif.url,
            previewUrl: target.gif.previewUrl,
            width: target.gif.width,
            height: target.gif.height,
          },
          target.replyTo ?? null,
          clientMessageId,
        );
        return;
      }
      const hasImages = Boolean(target.localAttachments?.length);
      if (!target.content && !hasImages) return;
      await sendMessage(
        target.content ?? "",
        clientMessageId,
        target.replyTo ?? null,
        target.localAttachments,
        target.mentionedAccountIds?.length || target.mentionAll
          ? {
              mentionedAccountIds: target.mentionedAccountIds,
              mentionAll: target.mentionAll,
            }
          : undefined,
      );
    },
    [messages, sendGifMessage, sendMessage],
  );

  const editMessage = useCallback(
    async (
      messageId: string,
      content: string,
      options?: {
        mentionedAccountIds?: string[];
        mentionAll?: boolean;
      },
    ) => {
      const trimmed = content.trim();
      const updated = await chatApi.editRoomMessage(
        roomId,
        messageId,
        trimmed || null,
        options,
      );
      setMessages((current) =>
        syncReplyPreviews(mergeAndSortMessages(current, [updated]), updated),
      );
      publishChatDmRoomsChanged();
      return updated;
    },
    [roomId],
  );

  const revokeMessage = useCallback(
    async (messageId: string) => {
      const revoked = await chatApi.revokeRoomMessage(roomId, messageId);
      setMessages((current) =>
        syncReplyPreviews(mergeAndSortMessages(current, [revoked]), revoked),
      );
      publishChatDmRoomsChanged();
      return revoked;
    },
    [roomId],
  );

  const applyHiddenMessageForMe = useCallback((messageId: string) => {
    if (!messageId) return;
    setMessages((current) => removeAndMaskHiddenMessage(current, messageId));
  }, []);

  const hideMessageForMe = useCallback(
    async (messageId: string) => {
      const hideResult = await chatApi.hideRoomMessageForMe(roomId, messageId);
      setMessages((current) => removeAndMaskHiddenMessage(current, messageId));
      publishChatDmRoomsChanged();
      return hideResult;
    },
    [roomId],
  );

  const pinMessage = useCallback(
    async (messageId: string) => {
      const pinnedMessage = await chatApi.pinMessage(roomId, messageId);
      applyRealtimeMessage(pinnedMessage, false);
      return pinnedMessage;
    },
    [applyRealtimeMessage, roomId],
  );

  const unpinMessage = useCallback(
    async (messageId: string) => {
      const unpinnedMessage = await chatApi.unpinMessage(roomId, messageId);
      applyRealtimeMessage(unpinnedMessage, false);
      return unpinnedMessage;
    },
    [applyRealtimeMessage, roomId],
  );

  const toggleReaction = useCallback(
    async (messageId: string, reactionType: ChatMessageReactionType) => {
      const target = messages.find((item) => item.messageId === messageId);
      if (!target || target.revoked || target.seq <= 0) return;

      const prevCounts = target.reactionCounts ?? {};
      const prevMine = target.myReaction ?? null;
      const normalizedPrevMine = normalizeMessageReactionEmoji(prevMine);
      const normalizedNextReaction =
        normalizeMessageReactionEmoji(reactionType) ?? reactionType;
      const isRemoving = normalizedPrevMine === normalizedNextReaction;
      const nextMine = isRemoving ? null : normalizedNextReaction;
      const optimisticCounts = applyOptimisticReaction(
        prevCounts,
        prevMine,
        nextMine,
      );

      setMessages((current) =>
        current.map((item) =>
          item.messageId === messageId
            ? {
                ...item,
                reactionCounts: optimisticCounts,
                myReaction: nextMine,
              }
            : item,
        ),
      );

      try {
        const result = isRemoving
          ? await chatApi.removeMessageReaction(roomId, messageId)
          : await chatApi.putMessageReaction(roomId, messageId, reactionType);
        setMessages((current) =>
          current.map((item) =>
            item.messageId === messageId
              ? {
                  ...item,
                  reactionCounts: result.reactionCounts ?? {},
                  myReaction: result.myReaction ?? null,
                }
              : item,
          ),
        );
      } catch (err) {
        setMessages((current) =>
          current.map((item) =>
            item.messageId === messageId
              ? {
                  ...item,
                  reactionCounts: prevCounts,
                  myReaction: prevMine,
                }
              : item,
          ),
        );
        throw err;
      }
    },
    [messages, roomId],
  );

  const markAllRead = useCallback(async () => {
    const maxSeq = messages.reduce(
      (max, item) => (item.seq > max ? item.seq : max),
      lastConfirmedSeqRef.current,
    );
    if (maxSeq <= 0) return;
    lastMarkedReadSeqRef.current = maxSeq;
    await chatApi.updateReadState(roomId, maxSeq);
    publishChatDmRoomsChanged();
  }, [roomId, messages]);

  const maxConfirmedSeq = useMemo(
    () =>
      messages.reduce(
        (max, item) => (item.seq > max ? item.seq : max),
        0,
      ),
    [messages],
  );

  return {
    messages,
    hasMore,
    loading,
    loadingOlder,
    loadOlderError,
    error,
    maxConfirmedSeq,
    reload: loadInitial,
    refresh: syncNewer,
    applyRealtimeMessage,
    applyRealtimeReaction,
    applyHiddenMessageForMe,
    loadOlder,
    sendMessage,
    sendGifMessage,
    retrySend,
    editMessage,
    revokeMessage,
    hideMessageForMe,
    pinMessage,
    unpinMessage,
    toggleReaction,
    markAllRead,
  };
}
