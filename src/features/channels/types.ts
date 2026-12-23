import type { ChatAttachmentSummary, ChatRoomLastActivity } from "@/src/features/chat/types";
import type { ProjectRole } from "@/src/types/database";

export type ChatPostCategory = "ANNOUNCEMENT" | "GENERAL";

export type ChatChannelPostStatus =
  | "PUBLISHED"
  | "DRAFT"
  | "SCHEDULED"
  | "PUBLISHING"
  | "ACTION_REQUIRED"
  | "PUBLISH_FAILED";

export type ChatPostReactionType = "LIKE" | "HEART" | "LAUGH" | "WOW" | "SAD" | "ANGRY";

export type SharedPostStatus = "AVAILABLE" | "UNAVAILABLE" | "DELETED";

export type ChannelScopeMode = "project" | "global";

export interface ChatChannelSummary {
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
}

export interface ChatChannelPage {
  items: ChatChannelSummary[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
}

export interface ChatChannelMember {
  id: string;
  roomId: string;
  accountId: string;
  displayName: string | null;
  avatarUrl: string | null;
  roomRole: "ADMIN" | "MEMBER";
  projectRole: ProjectRole | null;
  status: string;
  addedBy: string;
  approvedBy: string | null;
  lastReadSeq: number;
  joinedAt: string | null;
}

export interface ChatChannelDetail {
  roomId: string;
  roomType: string;
  projectId: string | null;
  defaultChannel: boolean;
  name: string;
  description: string | null;
  requireApproval: boolean;
  archivedAt: string | null;
  archivedBy: string | null;
  createdBy: string;
  createdAt: string;
  members: ChatChannelMember[];
  muted?: boolean;
}

export interface ChatChannelJoinRequest {
  requestId: string;
  roomId: string;
  accountId: string;
  displayName: string | null;
  avatarUrl: string | null;
  requestedBy: string;
  requestedAt: string;
}

export type JoinRequestDecision = "APPROVE" | "REJECT";

export interface ChatSharedPostPreview {
  postId: string;
  status: SharedPostStatus;
  channelId: string | null;
  projectId?: string | null;
  channelName: string | null;
  authorDisplayName: string | null;
  authorAvatarUrl?: string | null;
  postCategory?: ChatPostCategory | null;
  title: string | null;
  contentPreview: string | null;
  createdAt?: string | null;
}

export interface ChatChannelPost {
  postId: string;
  channelId: string;
  projectId: string | null;
  authorAccountId: string;
  authorDisplayName: string | null;
  authorAvatarUrl: string | null;
  clientPostId: string;
  title: string | null;
  postCategory: ChatPostCategory | null;
  content: string | null;
  contentHtml?: string | null;
  sharedPost: ChatSharedPostPreview | null;
  reactionCounts: Partial<Record<ChatPostReactionType, number>>;
  myReaction: ChatPostReactionType | null;
  commentCount?: number;
  deleted: boolean;
  editedAt: string | null;
  deletedAt: string | null;
  deletedBy: string | null;
  createdAt: string;
  attachments?: ChatAttachmentSummary[];
  mentionedAccountIds?: string[];
  mentionAll?: boolean;
  pinnedAt?: string | null;
  pinnedBy?: string | null;
  publicationStatus?: ChatChannelPostStatus;
  scheduledAt?: string | null;
  scheduleTimezone?: string | null;
  publishedAt?: string | null;
  publishFailureReason?: string | null;
}

export interface ChatChannelPostPage {
  items: ChatChannelPost[];
  nextCursor: string | null;
}

export interface ChatChannelPostReactionResult {
  postId: string;
  reactionCounts: Partial<Record<ChatPostReactionType, number>>;
  myReaction: ChatPostReactionType | null;
}

export interface ChatChannelPostShareResult {
  targetRoomId: string;
  targetRoomType: string;
  createdPostId: string | null;
  createdMessageId: string | null;
}

export interface ChatChannelPostComment {
  commentId: string;
  postId: string;
  channelId: string;
  projectId: string | null;
  authorAccountId: string;
  authorDisplayName: string | null;
  authorAvatarUrl: string | null;
  clientCommentId: string;
  content: string | null;
  editedAt: string | null;
  createdAt: string;
  parentCommentId?: string | null;
  replyToCommentId?: string | null;
  replyToAuthorAccountId?: string | null;
  replyToAuthorDisplayName?: string | null;
  attachments?: ChatAttachmentSummary[];
  deleted?: boolean;
  reactionCounts?: Partial<Record<ChatPostReactionType, number>>;
  myReaction?: ChatPostReactionType | null;
}

export interface ChatChannelPostCommentReactionResult {
  postId: string;
  commentId: string;
  reactionCounts: Partial<Record<ChatPostReactionType, number>>;
  myReaction: ChatPostReactionType | null;
}

export interface CreateChannelInput {
  name: string;
  description?: string;
  memberAccountIds?: string[];
  requireApproval?: boolean;
  idempotencyKey?: string;
}

export interface SaveChannelPostInput {
  clientPostId?: string;
  title?: string;
  postCategory: ChatPostCategory;
  content: string;
  contentHtml?: string | null;
  attachmentIds?: string[];
  mentionedAccountIds?: string[];
  mentionAll?: boolean;
  publicationStatus?: "PUBLISHED" | "DRAFT" | "SCHEDULED";
  scheduledAt?: string | null;
  scheduleTimezone?: string | null;
}

export interface ScheduleChannelPostInput {
  scheduledAt: string;
  scheduleTimezone?: string | null;
}

export interface ShareChannelPostInput {
  clientShareId?: string;
  targetRoomId: string;
  comment?: string;
}

export class ChannelApiError extends Error {
  status: number;
  errorCode: string;

  constructor(status: number, errorCode: string, message: string) {
    super(message);
    this.name = "ChannelApiError";
    this.status = status;
    this.errorCode = errorCode;
  }
}
