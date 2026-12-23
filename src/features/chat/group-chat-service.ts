import { apiFetch, bearerHeaders } from "@/src/features/auth/auth-api";
import { ChatRequestError, generateClientMessageId } from "./chat-service";
import type { ChatRoomPage } from "./types";
import type {
  ChatGroupDetail,
  ChatGroupInviteLink,
  ChatGroupInvitePreview,
  ChatGroupJoinPreview,
  ChatGroupMember,
  ChatJoinRequest,
  ChatRoomSummary,
  CreateGroupInviteLinkRequest,
  ProjectMemberOption,
} from "./group-types";

export const CHAT_GROUPS_CHANGED_EVENT = "project-go:chat-groups-changed";

export function publishChatGroupsChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(CHAT_GROUPS_CHANGED_EVENT));
  }
}

interface Envelope<T> {
  success?: boolean;
  message?: string;
  data?: T;
  errorCode?: string;
}

async function groupRequest<T>(path: string, init?: RequestInit): Promise<T> {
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
      "Không thể kết nối tới máy chủ Chat.",
      0,
      "API_UNAVAILABLE",
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const body = (await response.json().catch(() => null)) as
    | (Envelope<T> & Record<string, unknown>)
    | null;

  if (!response.ok) {
    throw new ChatRequestError(
      typeof body?.message === "string"
        ? body.message
        : `Yêu cầu thất bại (${response.status}).`,
      response.status,
      typeof body?.errorCode === "string" ? body.errorCode : undefined,
    );
  }

  if (body && typeof body === "object" && "data" in body && body.data !== undefined) {
    return body.data as T;
  }
  return body as unknown as T;
}

function groupBase(projectId: string | null): string {
  return projectId
    ? `/api/v1/projects/${encodeURIComponent(projectId)}/chat-groups`
    : "/api/v1/chat/groups";
}

export const groupChatApi = {
  listProjectMembers: (projectId: string) =>
    groupRequest<ProjectMemberOption[]>(
      `/api/projects/${encodeURIComponent(projectId)}/members`,
    ),

  listGroups: (
    projectId: string | null,
    options?: { archived?: boolean; page?: number; size?: number },
  ) => {
    const query = new URLSearchParams({
      archived: String(Boolean(options?.archived)),
      page: String(options?.page ?? 0),
      size: String(options?.size ?? 50),
    });
    return groupRequest<ChatRoomPage<ChatRoomSummary>>(
      `${groupBase(projectId)}?${query}`,
    );
  },

  createGroup: (
    projectId: string | null,
    payload: {
      name: string;
      description: string | null;
      memberAccountIds: string[];
      requireApproval: boolean;
    },
    idempotencyKey?: string,
  ) =>
    groupRequest<ChatGroupDetail>(groupBase(projectId), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey ?? generateClientMessageId(),
      },
      body: JSON.stringify(payload),
    }),

  getGroupDetail: (projectId: string | null, groupId: string) =>
    groupRequest<ChatGroupDetail>(
      `${groupBase(projectId)}/${encodeURIComponent(groupId)}`,
    ),

  updateGroup: (
    projectId: string | null,
    groupId: string,
    payload: {
      name?: string;
      description?: string | null;
      requireApproval?: boolean;
      avatarAttachmentId?: string | null;
      removeAvatar?: boolean;
    },
  ) =>
    groupRequest<ChatGroupDetail>(
      `${groupBase(projectId)}/${encodeURIComponent(groupId)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
    ),

  addMember: (projectId: string | null, groupId: string, accountId: string) =>
    groupRequest<ChatGroupMember>(
      `${groupBase(projectId)}/${encodeURIComponent(groupId)}/members`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountId }),
      },
    ),

  listJoinRequests: (projectId: string | null, groupId: string) =>
    groupRequest<ChatJoinRequest[]>(
      `${groupBase(projectId)}/${encodeURIComponent(groupId)}/join-requests`,
    ),

  handleJoinRequest: (
    projectId: string | null,
    groupId: string,
    requestId: string,
    decision: "APPROVE" | "REJECT",
  ) =>
    groupRequest<ChatGroupMember>(
      `${groupBase(projectId)}/${encodeURIComponent(groupId)}/join-requests/${encodeURIComponent(requestId)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      },
    ),

  removeMember: (projectId: string | null, groupId: string, accountId: string) =>
    groupRequest<void>(
      `${groupBase(projectId)}/${encodeURIComponent(groupId)}/members/${encodeURIComponent(accountId)}`,
      { method: "DELETE" },
    ),

  transferAdmin: (
    projectId: string | null,
    groupId: string,
    newAdminAccountId: string,
  ) =>
    groupRequest<ChatGroupDetail>(
      `${groupBase(projectId)}/${encodeURIComponent(groupId)}/admin-transfers`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newAdminAccountId }),
      },
    ),

  leaveGroup: (projectId: string | null, groupId: string) =>
    groupRequest<void>(
      `${groupBase(projectId)}/${encodeURIComponent(groupId)}/members/me`,
      { method: "DELETE" },
    ),

  archiveGroup: (projectId: string | null, groupId: string) =>
    groupRequest<ChatGroupDetail>(
      `${groupBase(projectId)}/${encodeURIComponent(groupId)}/archive`,
      { method: "POST" },
    ),

  getJoinPreview: (projectId: string | null, groupId: string) =>
    groupRequest<ChatGroupJoinPreview>(
      `${groupBase(projectId)}/${encodeURIComponent(groupId)}/join-preview`,
    ),

  joinGroupByLink: (projectId: string | null, groupId: string) =>
    groupRequest<ChatGroupMember>(
      `${groupBase(projectId)}/${encodeURIComponent(groupId)}/join`,
      { method: "POST" },
    ),

  createInviteLink: (
    projectId: string | null,
    groupId: string,
    payload: CreateGroupInviteLinkRequest,
  ) =>
    groupRequest<ChatGroupInviteLink>(
      `${groupBase(projectId)}/${encodeURIComponent(groupId)}/invite-links`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
    ),

  listInviteLinks: (projectId: string | null, groupId: string) =>
    groupRequest<ChatGroupInviteLink[]>(
      `${groupBase(projectId)}/${encodeURIComponent(groupId)}/invite-links`,
    ),

  revokeInviteLink: (
    projectId: string | null,
    groupId: string,
    linkId: string,
  ) =>
    groupRequest<ChatGroupInviteLink>(
      `${groupBase(projectId)}/${encodeURIComponent(groupId)}/invite-links/${encodeURIComponent(linkId)}`,
      { method: "DELETE" },
    ),

  previewInviteByToken: (token: string) =>
    groupRequest<ChatGroupInvitePreview>(
      `/api/v1/chat/group-invites/${encodeURIComponent(token)}/preview`,
    ),

  redeemInviteByToken: (token: string) =>
    groupRequest<ChatGroupMember>(
      `/api/v1/chat/group-invites/${encodeURIComponent(token)}/join`,
      { method: "POST" },
    ),
};
