import type { ChatSharedPostPreview } from "@/src/features/channels/types";

export interface ChatAccountSummary {
  accountId: string;
  displayName: string;
  email: string;
  avatarUrl: string | null;
  enabled: boolean;
}

export type ChatRoomLastActivityKind =
  | "MESSAGE"
  | "POST"
  | "SHARED_POST"
  | "GIF"
  | "REVOKED"
  | "DELETED";

export interface ChatRoomLastActivity {
  sourceId: string;
  kind: ChatRoomLastActivityKind | string;
  senderAccountId: string | null;
  senderDisplayName: string | null;
  previewText: string | null;
  occurredAt: string;
}

export interface DirectMessageRoom {
  roomId: string;
  roomType: "DM" | string;
  isSelfChat: boolean;
  directKey: string;
  peerAccount: ChatAccountSummary | null;
  lastSeq: number;
  lastReadSeq: number;
  peerLastReadSeq: number;
  unreadCount: number;
  createdAt: string;
  updatedAt: string;
  lastActivity?: ChatRoomLastActivity | null;
  muted?: boolean;
}

export type ChatAttachmentMediaKind = "IMAGE" | "DOCUMENT";

export interface ChatAttachmentSummary {
  attachmentId: string;
  originalFilename: string;
  contentType: string;
  mediaKind: ChatAttachmentMediaKind;
  sizeBytes: number;
}

export interface ChatRoomAttachmentItem {
  attachmentId: string;
  messageId: string;
  messageSeq: number;
  senderAccountId: string | null;
  originalFilename: string;
  contentType: string;
  mediaKind: ChatAttachmentMediaKind;
  sizeBytes: number;
  createdAt: string;
  downloadUrl: string | null;
}

export interface ChatMessageGif {
  provider: string;
  gifId: string;
  title: string | null;
  url: string;
  previewUrl: string | null;
  width: number;
  height: number;
}

export interface SendChatMessageGifPayload {
  gifId: string;
  title: string | null;
  url: string;
  previewUrl: string | null;
  width: number;
  height: number;
}

export interface ChatGifItem {
  gifId: string;
  title: string | null;
  url: string;
  previewUrl: string;
  width: number;
  height: number;
}

export interface ChatGifPage {
  items: ChatGifItem[];
  offset: number;
  limit: number;
  totalCount: number;
  hasMore: boolean;
}

export interface AttachmentPresignRequest {
  originalFilename: string;
  contentType: string;
  sizeBytes: number;
}

export interface AttachmentPresignResponse {
  attachmentId: string;
  uploadUrl: string;
  storageKey: string;
  expiresAt: string;
}

export interface AttachmentUrlResponse {
  attachmentId: string;
  downloadUrl: string;
  expiresAt: string;
}

export interface ChatRoomMuteResponse {
  roomId: string;
  muted: boolean;
}

export type ChatWallpaperType = "NONE" | "PRESET" | "CUSTOM";
export type ChatBubbleStyle = "SOLID" | "GLASS" | "OUTLINE";
export type ChatBubbleMotion = "NONE" | "SLIDE" | "BOUNCE" | "FADE";

export interface ChatRoomAppearance {
  roomId: string;
  wallpaperType: ChatWallpaperType;
  wallpaperPresetId: string | null;
  wallpaperAttachmentId: string | null;
  wallpaperUrl: string | null;
  derivedAccentColor: string | null;
  wallpaperIsDark: boolean;
  wallpaperOverlayOpacity: number;
  wallpaperBlurPx: number;
  bubbleStyle: ChatBubbleStyle;
  bubbleMotion: ChatBubbleMotion;
  updatedByAccountId: string | null;
  updatedAt: string | null;
}

export interface UpdateChatRoomAppearancePayload {
  wallpaperType: ChatWallpaperType;
  wallpaperPresetId: string | null;
  wallpaperAttachmentId: string | null;
  derivedAccentColor: string | null;
  wallpaperIsDark: boolean;
  wallpaperOverlayOpacity: number;
  wallpaperBlurPx: number;
  bubbleStyle: ChatBubbleStyle;
  bubbleMotion: ChatBubbleMotion;
}

export interface ChatRoomPage<T> {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
}

export type ChatMessageReactionType = string;

export type ChatMessageReactionCounts = Record<string, number>;

export interface ChatMessageReactionResponse {
  messageId: string;
  roomId: string;
  reactionCounts: ChatMessageReactionCounts;
  myReaction: ChatMessageReactionType | null;
}

export interface ChatMessageReactionChangedEvent {
  messageId: string;
  roomId: string;
  actorAccountId: string;
  reactionType: ChatMessageReactionType | null;
  reactionCounts: ChatMessageReactionCounts;
}

export interface ChatMessageReplyPreview {
  messageId: string;
  seq: number;
  senderAccountId: string;
  senderDisplayName: string | null;
  contentPreview: string | null;
  revoked: boolean;
  hiddenForMe?: boolean;
}

export interface ChatHideMessageResponse {
  roomId: string;
  messageId: string;
  hiddenAt: string;
}

export type ChatSystemEventType =
  | "MEMBER_ADDED"
  | "MEMBER_JOINED_BY_LINK"
  | "MEMBER_APPROVED"
  | "MEMBER_LEFT"
  | "MEMBER_REMOVED"
  | "ADMIN_TRANSFERRED"
  | "GROUP_ARCHIVED"
  | "ROOM_APPEARANCE_UPDATED"
  | "ROOM_APPEARANCE_RESET";

export interface LocalPendingImageAttachment {
  localId: string;
  file: File;
  mediaKind: ChatAttachmentMediaKind;
  previewUrl: string;
  originalFilename: string;
  contentType: string;
  sizeBytes: number;
  uploadedAttachmentId?: string;
}

export type LocalPendingAttachment = LocalPendingImageAttachment;

export interface ChatMessage {
  messageId: string;
  roomId: string;
  projectId: string | null;
  senderAccountId: string;
  senderDisplayName: string | null;
  senderAvatarUrl: string | null;
  seq: number;
  clientMessageId: string;
  title?: string | null;
  postCategory?: string | null;
  content: string | null;
  sharedPostId?: string | null;
  sharedPost?: ChatSharedPostPreview | null;
  revoked: boolean;
  editedAt: string | null;
  revokedAt: string | null;
  revokedBy: string | null;
  createdAt: string;
  replyTo?: ChatMessageReplyPreview | null;
  reactionCounts?: ChatMessageReactionCounts;
  myReaction?: ChatMessageReactionType | null;
  systemEventType?: ChatSystemEventType | null;
  systemTargetAccountId?: string | null;
  systemTargetDisplayName?: string | null;
  attachments?: ChatAttachmentSummary[];
  gif?: ChatMessageGif | null;
  mentionedAccountIds?: string[];
  mentionAll?: boolean;
  pinnedAt?: string | null;
  pinnedBy?: string | null;
}

export interface ChatMessagePage {
  items: ChatMessage[];
  nextBeforeSeq: number | null;
  lastSeqInPage: number | null;
  hasMore: boolean;
}

export interface ChatReadState {
  roomId: string;
  accountId: string;
  lastReadSeq: number;
  unreadCount: number;
}

export interface ChatSharedLink {
  messageId: string;
  seq: number;
  url: string;
  domain: string;
  senderAccountId: string;
  senderDisplayName: string | null;
  createdAt: string;
}

export type MessageDeliveryStatus = "sending" | "sent" | "failed";

export interface LocalChatMessage extends ChatMessage {
  deliveryStatus?: MessageDeliveryStatus;
  errorMessage?: string;
  localAttachments?: LocalPendingImageAttachment[];
}

export type ChatEventType =
  | "MESSAGE_CREATED"
  | "MESSAGE_UPDATED"
  | "MESSAGE_REVOKED"
  | "MESSAGE_HIDDEN_FOR_ME"
  | "READ_STATE_UPDATED"
  | "MEMBER_ADDED"
  | "MEMBER_JOIN_REQUESTED"
  | "MEMBER_REMOVED"
  | "GROUP_ADMIN_TRANSFERRED"
  | "CHANNEL_ARCHIVED"
  | "CHANNEL_UNARCHIVED"
  | "CHANNEL_UPDATED"
  | "GROUP_UPDATED"
  | "ACCESS_REVOKED"
  | "POST_CREATED"
  | "POST_UPDATED"
  | "POST_DELETED"
  | "POST_REACTION_CHANGED"
  | "POST_COMMENT_CREATED"
  | "POST_COMMENT_UPDATED"
  | "POST_COMMENT_DELETED"
  | "MESSAGE_REACTION_CHANGED"
  | "MESSAGE_PINNED"
  | "MESSAGE_UNPINNED"
  | "POST_PINNED"
  | "POST_UNPINNED"
  | "CHANNEL_READ_STATE_UPDATED"
  | "ROOM_MUTE_UPDATED"
  | "ROOM_APPEARANCE_UPDATED"
  | "TYPING_STARTED"
  | "TYPING_STOPPED"
  | "PRESENCE_UPDATED";

export type ChatPresenceStatus = "ONLINE" | "OFFLINE" | "UNAVAILABLE";

export interface ChatAccountPresence {
  accountId: string;
  status: ChatPresenceStatus;
  lastSeenAt: string | null;
}

export interface ChatMyPresenceSettings {
  accountId: string;
  hidden: boolean;
  hiddenDisplayMode: "OFFLINE" | "UNAVAILABLE";
  lastSeenAt: string | null;
  activeSessionCount: number;
}

export interface ChatTypingEventData {
  roomId: string;
  accountId: string;
  displayName: string | null;
  typing: boolean;
}

export interface ChatWsEventPayload {
  eventType: ChatEventType;
  roomId: string | null;
  projectId: string | null;
  timestamp: string;
  data: Record<string, unknown> | null;
}
