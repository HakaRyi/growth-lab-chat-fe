import { apiFetch, bearerHeaders } from "@/src/features/auth/auth-api";
import type {
  ChatAccountPresence,
  ChatAccountSummary,
  ChatGifPage,
  ChatHideMessageResponse,
  ChatMessage,
  ChatMessagePage,
  ChatMessageReactionResponse,
  ChatMessageReactionType,
  ChatMyPresenceSettings,
  ChatReadState,
  ChatRoomPage,
  ChatSharedLink,
  DirectMessageRoom,
  SendChatMessageGifPayload,
} from "./types";

export const CHAT_MAX_CONTENT_CODE_POINTS = 5000;
export const CHAT_DM_ROOMS_CHANGED_EVENT = "project-go:chat-dm-rooms-changed";

export function publishChatDmRoomsChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(CHAT_DM_ROOMS_CHANGED_EVENT));
  }
}

export function countCodePoints(text: string): number {
  return Array.from(text).length;
}

export function splitMessageContent(
  rawContent: string,
  maxCodePoints = CHAT_MAX_CONTENT_CODE_POINTS,
): string[] {
  const trimmed = rawContent.trim();
  if (!trimmed) return [];

  const limit = Math.max(1, maxCodePoints);
  let remaining = Array.from(trimmed);
  if (remaining.length <= limit) {
    return [trimmed];
  }

  const chunks: string[] = [];
  const minSoftBreak = Math.floor(limit * 0.5);

  while (remaining.length > limit) {
    let splitIndex = -1;
    for (let i = limit; i >= minSoftBreak; i--) {
      if (remaining[i] === "\n") {
        splitIndex = i;
        break;
      }
    }
    if (splitIndex <= 0) {
      for (let i = limit; i >= minSoftBreak; i--) {
        if (/\s/.test(remaining[i])) {
          splitIndex = i;
          break;
        }
      }
    }

    if (splitIndex > 0) {
      const chunkText = remaining.slice(0, splitIndex).join("").trimEnd();
      if (chunkText.length > 0) {
        chunks.push(chunkText);
      }
      remaining = Array.from(remaining.slice(splitIndex).join("").trimStart());
    } else {
      chunks.push(remaining.slice(0, limit).join(""));
      remaining = remaining.slice(limit);
    }
  }

  const tail = remaining.join("").trim();
  if (tail.length > 0) {
    chunks.push(tail);
  }
  return chunks;
}

export function generateClientMessageId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    const value = char === "x" ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

export class ChatRequestError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly errorCode?: string,
  ) {
    super(message);
    this.name = "ChatRequestError";
  }
}

interface ApiResponseEnvelope<T> {
  success?: boolean;
  message?: string;
  data?: T;
  errorCode?: string;
}

export async function chatRequest<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await apiFetch(path, {
      ...init,
      cache: "no-store",
      headers: {
        Accept: "application/json",
        ...bearerHeaders(),
        ...init?.headers,
      },
    });
  } catch {
    throw new ChatRequestError(
      "Chat API is unavailable.",
      0,
      "API_UNAVAILABLE",
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const body = (await response.json().catch(() => null)) as
    | (ApiResponseEnvelope<T> & Record<string, unknown>)
    | null;

  if (!response.ok) {
    throw new ChatRequestError(
      typeof body?.message === "string"
        ? body.message
        : `Request failed (${response.status}).`,
      response.status,
      typeof body?.errorCode === "string" ? body.errorCode : undefined,
    );
  }

  if (body && typeof body === "object" && "data" in body && body.data !== undefined) {
    return body.data as T;
  }

  return body as unknown as T;
}

export const chatApi = {
  listDirectMessages: (page = 0, size = 50) => {
    const query = new URLSearchParams({
      page: String(page),
      size: String(size),
    });
    return chatRequest<ChatRoomPage<DirectMessageRoom>>(
      `/api/v1/chat/direct-messages?${query}`,
    );
  },

  searchDirectMessageCandidates: (queryText = "", limit = 20) => {
    const query = new URLSearchParams({
      query: queryText,
      limit: String(limit),
    });
    return chatRequest<ChatAccountSummary[]>(
      `/api/v1/chat/direct-messages/candidates?${query}`,
    );
  },

  openOrCreateDirectMessage: (targetAccountId?: string | null) =>
    chatRequest<DirectMessageRoom>("/api/v1/chat/direct-messages", {
      method: "POST",
      body: JSON.stringify(
        targetAccountId ? { targetAccountId } : {},
      ),
    }),

  getRoomMessages: (
    roomId: string,
    options?: { beforeSeq?: number; afterSeq?: number; limit?: number },
  ) => {
    const query = new URLSearchParams();
    if (options?.beforeSeq !== undefined) {
      query.set("beforeSeq", String(options.beforeSeq));
    }
    if (options?.afterSeq !== undefined) {
      query.set("afterSeq", String(options.afterSeq));
    }
    if (options?.limit !== undefined) {
      query.set("limit", String(options.limit));
    }
    const suffix = query.toString() ? `?${query}` : "";
    return chatRequest<ChatMessagePage>(
      `/api/v1/chat/rooms/${encodeURIComponent(roomId)}/messages${suffix}`,
    );
  },

  sendRoomMessage: (
    roomId: string,
    payload: {
      clientMessageId: string;
      content: string | null;
      replyToMessageId?: string | null;
      attachmentIds?: string[];
      gif?: SendChatMessageGifPayload;
      mentionedAccountIds?: string[];
      mentionAll?: boolean;
    },
  ) =>
    chatRequest<ChatMessage>(
      `/api/v1/chat/rooms/${encodeURIComponent(roomId)}/messages`,
      {
        method: "POST",
        body: JSON.stringify({
          clientMessageId: payload.clientMessageId,
          content: payload.content,
          ...(payload.replyToMessageId
            ? { replyToMessageId: payload.replyToMessageId }
            : {}),
          ...(payload.attachmentIds && payload.attachmentIds.length > 0
            ? { attachmentIds: payload.attachmentIds }
            : {}),
          ...(payload.gif ? { gif: payload.gif } : {}),
          ...(payload.mentionedAccountIds && payload.mentionedAccountIds.length > 0
            ? { mentionedAccountIds: payload.mentionedAccountIds }
            : {}),
          ...(payload.mentionAll ? { mentionAll: true } : {}),
        }),
      },
    ),

  getTrendingGifs: (limit = 24, offset = 0) => {
    const query = new URLSearchParams({
      limit: String(limit),
      offset: String(offset),
    });
    return chatRequest<ChatGifPage>(`/api/v1/chat/gifs/trending?${query}`);
  },

  searchGifs: (queryText: string, limit = 24, offset = 0) => {
    const query = new URLSearchParams({
      q: queryText,
      limit: String(limit),
      offset: String(offset),
    });
    return chatRequest<ChatGifPage>(`/api/v1/chat/gifs/search?${query}`);
  },

  editRoomMessage: (
    roomId: string,
    messageId: string,
    content: string | null,
    options?: {
      mentionedAccountIds?: string[];
      mentionAll?: boolean;
    },
  ) =>
    chatRequest<ChatMessage>(
      `/api/v1/chat/rooms/${encodeURIComponent(roomId)}/messages/${encodeURIComponent(messageId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({
          content,
          ...(options?.mentionedAccountIds !== undefined
            ? { mentionedAccountIds: options.mentionedAccountIds }
            : {}),
          ...(options?.mentionAll !== undefined
            ? { mentionAll: options.mentionAll }
            : {}),
        }),
      },
    ),

  listPinnedMessages: (roomId: string) =>
    chatRequest<ChatMessage[]>(
      `/api/v1/chat/rooms/${encodeURIComponent(roomId)}/messages/pinned`,
    ),

  pinMessage: (roomId: string, messageId: string) =>
    chatRequest<ChatMessage>(
      `/api/v1/chat/rooms/${encodeURIComponent(roomId)}/messages/${encodeURIComponent(messageId)}/pin`,
      {
        method: "POST",
      },
    ),

  unpinMessage: (roomId: string, messageId: string) =>
    chatRequest<ChatMessage>(
      `/api/v1/chat/rooms/${encodeURIComponent(roomId)}/messages/${encodeURIComponent(messageId)}/pin`,
      {
        method: "DELETE",
      },
    ),

  revokeRoomMessage: (roomId: string, messageId: string) =>
    chatRequest<ChatMessage>(
      `/api/v1/chat/rooms/${encodeURIComponent(roomId)}/messages/${encodeURIComponent(messageId)}`,
      {
        method: "DELETE",
      },
    ),

  hideRoomMessageForMe: (roomId: string, messageId: string) =>
    chatRequest<ChatHideMessageResponse>(
      `/api/v1/chat/rooms/${encodeURIComponent(roomId)}/messages/${encodeURIComponent(messageId)}/hide`,
      {
        method: "POST",
      },
    ),

  putMessageReaction: (
    roomId: string,
    messageId: string,
    reactionType: ChatMessageReactionType,
  ) =>
    chatRequest<ChatMessageReactionResponse>(
      `/api/v1/chat/rooms/${encodeURIComponent(roomId)}/messages/${encodeURIComponent(messageId)}/reactions`,
      {
        method: "PUT",
        body: JSON.stringify({ reactionType }),
      },
    ),

  removeMessageReaction: (roomId: string, messageId: string) =>
    chatRequest<ChatMessageReactionResponse>(
      `/api/v1/chat/rooms/${encodeURIComponent(roomId)}/messages/${encodeURIComponent(messageId)}/reactions`,
      {
        method: "DELETE",
      },
    ),

  updateReadState: (roomId: string, lastReadSeq: number) =>
    chatRequest<ChatReadState>(
      `/api/v1/chat/rooms/${encodeURIComponent(roomId)}/read-state`,
      {
        method: "PUT",
        body: JSON.stringify({ lastReadSeq }),
      },
    ),

  searchMessages: (
    roomId: string,
    query: string,
    limit = 20,
    filters?: {
      senderAccountId?: string | null;
      from?: string | null;
      to?: string | null;
    },
  ) => {
    const params = new URLSearchParams({
      limit: String(limit),
    });
    if (query.trim()) {
      params.set("q", query.trim());
    }
    if (filters?.senderAccountId) {
      params.set("senderAccountId", filters.senderAccountId);
    }
    if (filters?.from) {
      params.set("from", filters.from);
    }
    if (filters?.to) {
      params.set("to", filters.to);
    }
    return chatRequest<ChatMessage[]>(
      `/api/v1/chat/rooms/${encodeURIComponent(roomId)}/messages/search?${params.toString()}`,
    );
  },

  listSharedLinks: (roomId: string, limit = 20, beforeSeq?: number) => {
    const queryParams = new URLSearchParams({
      limit: String(limit),
    });
    if (typeof beforeSeq === "number" && beforeSeq > 0) {
      queryParams.set("beforeSeq", String(beforeSeq));
    }
    return chatRequest<ChatSharedLink[]>(
      `/api/v1/chat/rooms/${encodeURIComponent(roomId)}/messages/links?${queryParams.toString()}`,
    );
  },

  getAccountPresence: (accountIds: string[]) => {
    const params = new URLSearchParams();
    for (const accountId of accountIds) {
      if (accountId) {
        params.append("accountIds", accountId);
      }
    }
    return chatRequest<ChatAccountPresence[]>(
      `/api/v1/chat/presence?${params.toString()}`,
    );
  },

  getMyPresenceSettings: () =>
    chatRequest<ChatMyPresenceSettings>("/api/v1/chat/presence/me"),

  updateMyPresenceSettings: (hidden: boolean) =>
    chatRequest<ChatMyPresenceSettings>("/api/v1/chat/presence/me", {
      method: "PUT",
      body: JSON.stringify({ hidden }),
    }),

  sendPresenceHeartbeat: (deviceId?: string) =>
    chatRequest<ChatMyPresenceSettings>("/api/v1/chat/presence/heartbeat", {
      method: "POST",
      body: JSON.stringify(deviceId ? { deviceId } : {}),
    }),
};
