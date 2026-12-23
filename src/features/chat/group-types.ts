import type { ChatRoomLastActivity } from "./types";

export type { ChatEventType, ChatWsEventPayload } from "./types";

export type ChatRoomStatus =
  | "ACTIVE"
  | "PENDING_ACTIVATION"
  | "SUSPENDED_MIN_MEMBERS"
  | "ARCHIVED";

export interface ChatRoomSummary {
  roomId: string;
  roomType: string;
  projectId: string | null;
  defaultChannel: boolean;
  name: string;
  lastSeq: number;
  lastReadSeq: number;
  unreadCount: number;
  archived: boolean;
  updatedAt: string;
  lastActivity?: ChatRoomLastActivity | null;
  muted?: boolean;
  avatarUrl?: string | null;
}

export interface ChatGroupMember {
  id: string;
  roomId: string;
  accountId: string;
  displayName: string | null;
  avatarUrl: string | null;
  roomRole: "ADMIN" | "MEMBER" | string;
  projectRole: string | null;
  status: "ACTIVE" | "PENDING_APPROVAL" | "REMOVED" | string;
  addedBy: string | null;
  approvedBy: string | null;
  lastReadSeq: number;
  joinedAt: string | null;
}

export interface ChatGroupDetail {
  roomId: string;
  roomType: string;
  projectId: string | null;
  defaultGroup: boolean;
  status: ChatRoomStatus;
  name: string;
  description: string | null;
  requireApproval: boolean;
  lastSeq: number;
  lastReadSeq: number;
  unreadCount: number;
  archivedAt: string | null;
  createdBy: string;
  createdAt: string;
  members: ChatGroupMember[];
  muted?: boolean;
  avatarAttachmentId?: string | null;
  avatarUrl?: string | null;
}

export interface ChatGroupJoinPreview {
  roomId: string;
  projectId: string | null;
  name: string;
  description: string | null;
  memberCount: number;
  requireApproval: boolean;
  archived: boolean;
  defaultGroup: boolean;
  membershipStatus: "ACTIVE" | "PENDING_APPROVAL" | "REMOVED" | "NONE" | string;
  avatarUrl?: string | null;
}

export interface ChatJoinRequest {
  requestId: string;
  roomId: string;
  accountId: string;
  displayName: string | null;
  avatarUrl: string | null;
  addedBy: string | null;
  requestedAt: string | null;
}

export interface ProjectMemberOption {
  membershipId: string;
  accountId: string;
  displayName: string | null;
  email: string | null;
  avatarUrl: string | null;
  roleCode: string;
  membershipStatus: string;
}

export type ChatGroupInviteLinkStatus =
  | "ACTIVE"
  | "REVOKED"
  | "EXPIRED"
  | "EXHAUSTED";

export interface ChatGroupInviteLink {
  id: string;
  roomId: string;
  projectId: string | null;
  tokenPrefix: string;
  inviteToken: string | null;
  invitePath: string | null;
  createdBy: string;
  createdByDisplayName: string | null;
  createdAt: string;
  expiresAt: string | null;
  maxUses: number | null;
  usedCount: number;
  status: ChatGroupInviteLinkStatus | string;
  revokedAt: string | null;
  revokedBy: string | null;
}

export interface CreateGroupInviteLinkRequest {
  expiresInMinutes?: number | null;
  maxUses?: number | null;
  neverExpires?: boolean;
}

export interface ChatGroupInvitePreview {
  roomId: string;
  projectId: string | null;
  name: string;
  description: string | null;
  activeMemberCount: number;
  requireApproval: boolean;
  archived: boolean;
  isDefault: boolean;
  membershipStatus: "ACTIVE" | "PENDING_APPROVAL" | "REMOVED" | "NONE" | string;
  avatarUrl?: string | null;
  expiresAt: string | null;
  maxUses: number | null;
  usedCount: number;
}
