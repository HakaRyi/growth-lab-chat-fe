import { apiFetch, bearerHeaders } from "@/src/features/auth/auth-api";
import { messages, type TranslationKey } from "@/src/lib/i18n/messages";
import {
  ChannelApiError,
  type ChannelScopeMode,
  type ChatChannelDetail,
  type ChatChannelJoinRequest,
  type ChatChannelMember,
  type ChatChannelPage,
  type ChatChannelPost,
  type ChatChannelPostComment,
  type ChatChannelPostCommentReactionResult,
  type ChatChannelPostPage,
  type ChatChannelPostReactionResult,
  type ChatChannelPostShareResult,
  type ChatChannelPostStatus,
  type ChatPostReactionType,
  type CreateChannelInput,
  type JoinRequestDecision,
  type SaveChannelPostInput,
  type ScheduleChannelPostInput,
  type ShareChannelPostInput,
} from "./types";

const REQUEST_TIMEOUT_MS = 10_000;

export const CHAT_CHANNELS_CHANGED_EVENT = "project-go-chat-channels-changed";

export function notifyChannelsChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(CHAT_CHANNELS_CHANGED_EVENT));
  }
}

function channelBase(mode: ChannelScopeMode, projectId: string | null): string {
  if (mode === "project") {
    if (!projectId) throw new ChannelApiError(400, "VALIDATION_FAILED", "Project ID is required");
    return `/api/v1/projects/${encodeURIComponent(projectId)}/chat-channels`;
  }
  return "/api/v1/chat/channels";
}

function createClientUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await apiFetch(path, {
      ...init,
      cache: "no-store",
      headers: { ...bearerHeaders(), ...init.headers },
      signal: controller.signal,
    });
    if (response.status === 204) {
      return undefined as T;
    }
    const body = (await response.json().catch(() => null)) as
      | { success?: boolean; data?: T; errorCode?: string; code?: string; message?: string }
      | null;
    if (!response.ok) {
      throw new ChannelApiError(
        response.status,
        body?.errorCode ?? body?.code ?? `HTTP_${response.status}`,
        body?.message ?? (response.statusText || "Request failed"),
      );
    }
    if (body && typeof body === "object" && "data" in body) {
      return body.data as T;
    }
    return body as unknown as T;
  } catch (error) {
    if (error instanceof ChannelApiError) throw error;
    if (controller.signal.aborted) {
      throw new ChannelApiError(0, "REQUEST_TIMEOUT", "Request timed out");
    }
    throw new ChannelApiError(0, "API_UNAVAILABLE", "Backend API is unavailable");
  } finally {
    window.clearTimeout(timeout);
  }
}

export const channelApi = {
  listChannels(
    mode: ChannelScopeMode,
    projectId: string | null,
    archived: boolean,
    page = 0,
    size = 50,
  ): Promise<ChatChannelPage> {
    const params = new URLSearchParams({
      archived: String(archived),
      page: String(page),
      size: String(size),
    });
    return requestJson<ChatChannelPage>(`${channelBase(mode, projectId)}?${params.toString()}`);
  },

  createChannel(
    mode: ChannelScopeMode,
    projectId: string | null,
    input: CreateChannelInput,
  ): Promise<ChatChannelDetail> {
    const key = input.idempotencyKey ?? createClientUuid();
    return requestJson<ChatChannelDetail>(channelBase(mode, projectId), {
      method: "POST",
      headers: { "Idempotency-Key": key },
      body: JSON.stringify({
        name: input.name,
        description: input.description || null,
        memberAccountIds: input.memberAccountIds ?? [],
        requireApproval: Boolean(input.requireApproval),
      }),
    }).then((detail) => {
      notifyChannelsChanged();
      return detail;
    });
  },

  getChannelDetail(
    mode: ChannelScopeMode,
    projectId: string | null,
    channelId: string,
  ): Promise<ChatChannelDetail> {
    return requestJson<ChatChannelDetail>(
      `${channelBase(mode, projectId)}/${encodeURIComponent(channelId)}`,
    );
  },

  updateSettings(
    mode: ChannelScopeMode,
    projectId: string | null,
    channelId: string,
    requireApproval: boolean,
  ): Promise<ChatChannelDetail> {
    return requestJson<ChatChannelDetail>(
      `${channelBase(mode, projectId)}/${encodeURIComponent(channelId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ requireApproval }),
      },
    );
  },

  addMember(
    mode: ChannelScopeMode,
    projectId: string | null,
    channelId: string,
    accountId: string,
  ): Promise<ChatChannelMember> {
    return requestJson<ChatChannelMember>(
      `${channelBase(mode, projectId)}/${encodeURIComponent(channelId)}/members`,
      {
        method: "POST",
        body: JSON.stringify({ accountId }),
      },
    );
  },

  listJoinRequests(
    mode: ChannelScopeMode,
    projectId: string | null,
    channelId: string,
  ): Promise<ChatChannelJoinRequest[]> {
    return requestJson<ChatChannelJoinRequest[]>(
      `${channelBase(mode, projectId)}/${encodeURIComponent(channelId)}/join-requests`,
    );
  },

  handleJoinRequest(
    mode: ChannelScopeMode,
    projectId: string | null,
    channelId: string,
    requestId: string,
    decision: JoinRequestDecision,
  ): Promise<ChatChannelMember> {
    return requestJson<ChatChannelMember>(
      `${channelBase(mode, projectId)}/${encodeURIComponent(channelId)}/join-requests/${encodeURIComponent(requestId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ decision }),
      },
    );
  },

  removeMember(
    mode: ChannelScopeMode,
    projectId: string | null,
    channelId: string,
    accountId: string,
  ): Promise<void> {
    return requestJson<void>(
      `${channelBase(mode, projectId)}/${encodeURIComponent(channelId)}/members/${encodeURIComponent(accountId)}`,
      { method: "DELETE" },
    );
  },

  archiveChannel(
    mode: ChannelScopeMode,
    projectId: string | null,
    channelId: string,
  ): Promise<ChatChannelDetail> {
    return requestJson<ChatChannelDetail>(
      `${channelBase(mode, projectId)}/${encodeURIComponent(channelId)}/archive`,
      { method: "POST" },
    ).then((detail) => {
      notifyChannelsChanged();
      return detail;
    });
  },

  unarchiveChannel(
    mode: ChannelScopeMode,
    projectId: string | null,
    channelId: string,
  ): Promise<ChatChannelDetail> {
    return requestJson<ChatChannelDetail>(
      `${channelBase(mode, projectId)}/${encodeURIComponent(channelId)}/archive`,
      { method: "DELETE" },
    ).then((detail) => {
      notifyChannelsChanged();
      return detail;
    });
  },

  listPosts(
    mode: ChannelScopeMode,
    projectId: string | null,
    channelId: string,
    beforeCursor?: string | null,
    size = 20,
  ): Promise<ChatChannelPostPage> {
    const params = new URLSearchParams({ size: String(size) });
    if (beforeCursor) params.set("before", beforeCursor);
    return requestJson<ChatChannelPostPage>(
      `${channelBase(mode, projectId)}/${encodeURIComponent(channelId)}/posts?${params.toString()}`,
    );
  },

  createPost(
    mode: ChannelScopeMode,
    projectId: string | null,
    channelId: string,
    input: SaveChannelPostInput,
  ): Promise<ChatChannelPost> {
    return requestJson<ChatChannelPost>(
      `${channelBase(mode, projectId)}/${encodeURIComponent(channelId)}/posts`,
      {
        method: "POST",
        body: JSON.stringify({
          clientPostId: input.clientPostId ?? createClientUuid(),
          title: input.title?.trim() || null,
          postCategory: input.postCategory,
          content: input.content,
          contentHtml: input.contentHtml ?? null,
          attachmentIds: input.attachmentIds?.length ? input.attachmentIds : undefined,
          mentionedAccountIds: input.mentionedAccountIds?.length ? input.mentionedAccountIds : undefined,
          mentionAll: Boolean(input.mentionAll),
          publicationStatus: input.publicationStatus,
          scheduledAt: input.scheduledAt ?? undefined,
          scheduleTimezone: input.scheduleTimezone ?? undefined,
        }),
      },
    );
  },

  updatePost(
    mode: ChannelScopeMode,
    projectId: string | null,
    channelId: string,
    postId: string,
    input: SaveChannelPostInput,
  ): Promise<ChatChannelPost> {
    return requestJson<ChatChannelPost>(
      `${channelBase(mode, projectId)}/${encodeURIComponent(channelId)}/posts/${encodeURIComponent(postId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({
          title: input.title?.trim() || null,
          postCategory: input.postCategory,
          content: input.content,
          contentHtml: input.contentHtml ?? null,
          mentionedAccountIds: input.mentionedAccountIds ?? [],
          mentionAll: Boolean(input.mentionAll),
          scheduledAt: input.scheduledAt ?? undefined,
          scheduleTimezone: input.scheduleTimezone ?? undefined,
        }),
      },
    );
  },

  listDrafts(
    mode: ChannelScopeMode,
    projectId: string | null,
    channelId: string,
    status?: ChatChannelPostStatus,
  ): Promise<ChatChannelPost[]> {
    const query = status ? `?status=${encodeURIComponent(status)}` : "";
    return requestJson<ChatChannelPost[]>(
      `${channelBase(mode, projectId)}/${encodeURIComponent(channelId)}/posts/drafts${query}`,
    );
  },

  schedulePost(
    mode: ChannelScopeMode,
    projectId: string | null,
    channelId: string,
    postId: string,
    input: ScheduleChannelPostInput,
  ): Promise<ChatChannelPost> {
    return requestJson<ChatChannelPost>(
      `${channelBase(mode, projectId)}/${encodeURIComponent(channelId)}/posts/${encodeURIComponent(postId)}/schedule`,
      {
        method: "POST",
        body: JSON.stringify({
          scheduledAt: input.scheduledAt,
          scheduleTimezone: input.scheduleTimezone ?? undefined,
        }),
      },
    );
  },

  cancelSchedule(
    mode: ChannelScopeMode,
    projectId: string | null,
    channelId: string,
    postId: string,
  ): Promise<ChatChannelPost> {
    return requestJson<ChatChannelPost>(
      `${channelBase(mode, projectId)}/${encodeURIComponent(channelId)}/posts/${encodeURIComponent(postId)}/schedule`,
      { method: "DELETE" },
    );
  },

  publishDraft(
    mode: ChannelScopeMode,
    projectId: string | null,
    channelId: string,
    postId: string,
  ): Promise<ChatChannelPost> {
    return requestJson<ChatChannelPost>(
      `${channelBase(mode, projectId)}/${encodeURIComponent(channelId)}/posts/${encodeURIComponent(postId)}/publish`,
      { method: "POST" },
    );
  },

  searchPosts(
    mode: ChannelScopeMode,
    projectId: string | null,
    channelId: string,
    query: string,
    limit = 20,
  ): Promise<ChatChannelPost[]> {
    const params = new URLSearchParams({
      q: query,
      limit: String(limit),
    });
    return requestJson<ChatChannelPost[]>(
      `${channelBase(mode, projectId)}/${encodeURIComponent(channelId)}/posts/search?${params.toString()}`,
    );
  },

  listPinnedPosts(
    mode: ChannelScopeMode,
    projectId: string | null,
    channelId: string,
  ): Promise<ChatChannelPost[]> {
    return requestJson<ChatChannelPost[]>(
      `${channelBase(mode, projectId)}/${encodeURIComponent(channelId)}/posts/pinned`,
    );
  },

  pinPost(
    mode: ChannelScopeMode,
    projectId: string | null,
    channelId: string,
    postId: string,
  ): Promise<ChatChannelPost> {
    return requestJson<ChatChannelPost>(
      `${channelBase(mode, projectId)}/${encodeURIComponent(channelId)}/posts/${encodeURIComponent(postId)}/pin`,
      { method: "POST" },
    );
  },

  unpinPost(
    mode: ChannelScopeMode,
    projectId: string | null,
    channelId: string,
    postId: string,
  ): Promise<ChatChannelPost> {
    return requestJson<ChatChannelPost>(
      `${channelBase(mode, projectId)}/${encodeURIComponent(channelId)}/posts/${encodeURIComponent(postId)}/pin`,
      { method: "DELETE" },
    );
  },

  markChannelRead(channelId: string, lastReadSeq: number): Promise<void> {
    return requestJson<unknown>(
      `/api/v1/chat/rooms/${encodeURIComponent(channelId)}/read-state`,
      {
        method: "PUT",
        body: JSON.stringify({ lastReadSeq }),
      },
    ).then(() => undefined);
  },

  deletePost(
    mode: ChannelScopeMode,
    projectId: string | null,
    channelId: string,
    postId: string,
  ): Promise<ChatChannelPost> {
    return requestJson<ChatChannelPost>(
      `${channelBase(mode, projectId)}/${encodeURIComponent(channelId)}/posts/${encodeURIComponent(postId)}`,
      { method: "DELETE" },
    );
  },

  upsertReaction(
    mode: ChannelScopeMode,
    projectId: string | null,
    channelId: string,
    postId: string,
    reactionType: ChatPostReactionType,
  ): Promise<ChatChannelPostReactionResult> {
    return requestJson<ChatChannelPostReactionResult>(
      `${channelBase(mode, projectId)}/${encodeURIComponent(channelId)}/posts/${encodeURIComponent(postId)}/reactions/me`,
      {
        method: "PUT",
        body: JSON.stringify({ reactionType }),
      },
    );
  },

  removeReaction(
    mode: ChannelScopeMode,
    projectId: string | null,
    channelId: string,
    postId: string,
  ): Promise<void> {
    return requestJson<void>(
      `${channelBase(mode, projectId)}/${encodeURIComponent(channelId)}/posts/${encodeURIComponent(postId)}/reactions/me`,
      { method: "DELETE" },
    );
  },

  sharePost(
    mode: ChannelScopeMode,
    projectId: string | null,
    channelId: string,
    postId: string,
    input: ShareChannelPostInput,
  ): Promise<ChatChannelPostShareResult> {
    return requestJson<ChatChannelPostShareResult>(
      `${channelBase(mode, projectId)}/${encodeURIComponent(channelId)}/posts/${encodeURIComponent(postId)}/shares`,
      {
        method: "POST",
        body: JSON.stringify({
          clientShareId: input.clientShareId ?? createClientUuid(),
          targetRoomId: input.targetRoomId,
          comment: input.comment?.trim() || null,
        }),
      },
    );
  },

  listComments(
    mode: ChannelScopeMode,
    projectId: string | null,
    channelId: string,
    postId: string,
  ): Promise<ChatChannelPostComment[]> {
    return requestJson<ChatChannelPostComment[]>(
      `${channelBase(mode, projectId)}/${encodeURIComponent(channelId)}/posts/${encodeURIComponent(postId)}/comments`,
    );
  },

  createComment(
    mode: ChannelScopeMode,
    projectId: string | null,
    channelId: string,
    postId: string,
    content: string | null,
    options?:
      | string
      | {
          clientCommentId?: string;
          replyToCommentId?: string | null;
          attachmentIds?: string[];
        },
  ): Promise<ChatChannelPostComment> {
    const normalizedOptions =
      typeof options === "string" ? { clientCommentId: options } : (options ?? {});
    const replyToCommentId = normalizedOptions.replyToCommentId ?? null;
    const attachmentIds = normalizedOptions.attachmentIds ?? [];
    return requestJson<ChatChannelPostComment>(
      `${channelBase(mode, projectId)}/${encodeURIComponent(channelId)}/posts/${encodeURIComponent(postId)}/comments`,
      {
        method: "POST",
        body: JSON.stringify({
          clientCommentId: normalizedOptions.clientCommentId ?? createClientUuid(),
          content,
          ...(replyToCommentId ? { replyToCommentId } : {}),
          ...(attachmentIds.length > 0 ? { attachmentIds } : {}),
        }),
      },
    );
  },

  updateComment(
    mode: ChannelScopeMode,
    projectId: string | null,
    channelId: string,
    postId: string,
    commentId: string,
    content: string | null,
  ): Promise<ChatChannelPostComment> {
    return requestJson<ChatChannelPostComment>(
      `${channelBase(mode, projectId)}/${encodeURIComponent(channelId)}/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ content }),
      },
    );
  },

  deleteComment(
    mode: ChannelScopeMode,
    projectId: string | null,
    channelId: string,
    postId: string,
    commentId: string,
  ): Promise<void> {
    return requestJson<void>(
      `${channelBase(mode, projectId)}/${encodeURIComponent(channelId)}/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`,
      { method: "DELETE" },
    );
  },

  upsertCommentReaction(
    mode: ChannelScopeMode,
    projectId: string | null,
    channelId: string,
    postId: string,
    commentId: string,
    reactionType: ChatPostReactionType,
  ): Promise<ChatChannelPostCommentReactionResult> {
    return requestJson<ChatChannelPostCommentReactionResult>(
      `${channelBase(mode, projectId)}/${encodeURIComponent(channelId)}/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/reactions/me`,
      {
        method: "PUT",
        body: JSON.stringify({ reactionType }),
      },
    );
  },

  removeCommentReaction(
    mode: ChannelScopeMode,
    projectId: string | null,
    channelId: string,
    postId: string,
    commentId: string,
  ): Promise<void> {
    return requestJson<void>(
      `${channelBase(mode, projectId)}/${encodeURIComponent(channelId)}/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/reactions/me`,
      { method: "DELETE" },
    );
  },
};

export function channelErrorMessage(
  error: unknown,
  t: (key: TranslationKey) => string = (key) => messages.vi[key],
): string {
  if (error instanceof ChannelApiError) {
    switch (error.errorCode) {
      case "PROJECT_ARCHIVED":
        return t("chat.channel.errProjectArchived");
      case "CHANNEL_ARCHIVED":
        return t("chat.channel.errChannelArchived");
      case "CHANNEL_POST_DELETED":
        return t("chat.channel.errPostDeleted");
      case "INVALID_SCHEDULE_TIME":
        return t("chat.channel.errInvalidScheduleTime");
      case "CHANNEL_POST_INVALID_STATE":
        return t("chat.channel.errPostInvalidState");
      case "PIN_LIMIT_REACHED":
        return t("chat.channel.errPinLimit");
      case "ATTACHMENT_SIZE_EXCEEDED":
        return t("chat.channel.errAttachmentQuota");
      case "ATTACHMENT_TYPE_NOT_ALLOWED":
        return t("chat.channel.errAttachmentType");
      case "ATTACHMENT_UPLOAD_INCOMPLETE":
        return t("chat.channel.errAttachmentUpload");
      case "RESOURCE_CONFLICT":
        return error.message || t("chat.channel.errConflict");
      case "PROJECT_ACCESS_DENIED":
        return t("chat.channel.errForbidden");
      case "RESOURCE_NOT_FOUND":
        return t("chat.channel.errNotFound");
      default:
        return error.message || t("chat.channel.errGeneric");
    }
  }
  if (error instanceof Error && error.message) return error.message;
  return t("chat.channel.errGeneric");
}
