import type { ProjectRole } from "@/src/types/database";
import type { ChatChannelDetail, ChatChannelMember, ChatChannelPost } from "./types";

export interface ChannelPermissionInput {
  mode: "project" | "global";
  projectRole: ProjectRole | null;
  projectArchived: boolean;
  channel: Pick<ChatChannelDetail, "defaultChannel" | "archivedAt" | "members"> | null;
  callerAccountId: string | null;
}

function findCallerChannelMember(
  channel: Pick<ChatChannelDetail, "members"> | null,
  callerAccountId: string | null,
): ChatChannelMember | null {
  if (!channel || !callerAccountId) return null;
  return channel.members.find((m) => m.accountId === callerAccountId) ?? null;
}

export function isChannelWritable(input: ChannelPermissionInput): boolean {
  if (!input.channel) return false;
  if (input.channel.archivedAt !== null) return false;
  if (input.mode === "project" && input.projectArchived) return false;
  if (input.mode === "project" && input.projectRole === "VIEWER") return false;
  return true;
}

export function canCreateChannel(
  mode: "project" | "global",
  projectRole: ProjectRole | null,
  projectArchived: boolean,
): boolean {
  if (mode === "global") return true;
  return projectRole === "OWNER" && !projectArchived;
}

export function canPublishPost(input: ChannelPermissionInput): boolean {
  return isChannelWritable(input) && findCallerChannelMember(input.channel, input.callerAccountId) !== null;
}

export function canAddChannelMember(input: ChannelPermissionInput): boolean {
  return canPublishPost(input);
}

export function canManageChannelApprovals(input: ChannelPermissionInput): boolean {
  if (!input.channel || !input.callerAccountId || input.channel.defaultChannel) return false;
  if (input.mode === "project") {
    if (input.projectArchived) return false;
    if (input.projectRole !== "OWNER" && input.projectRole !== "ADMIN") return false;
    return findCallerChannelMember(input.channel, input.callerAccountId) !== null;
  }
  const callerMember = findCallerChannelMember(input.channel, input.callerAccountId);
  return callerMember?.roomRole === "ADMIN";
}

export function canEditPost(input: ChannelPermissionInput, post: ChatChannelPost): boolean {
  if (!isChannelWritable(input) || post.deleted || !input.callerAccountId) return false;
  return post.authorAccountId === input.callerAccountId;
}

export function canDeletePost(input: ChannelPermissionInput, post: ChatChannelPost): boolean {
  if (!isChannelWritable(input) || post.deleted || !input.callerAccountId) return false;
  if (post.authorAccountId === input.callerAccountId) return true;
  if (input.mode === "project") return input.projectRole === "OWNER";
  const callerMember = findCallerChannelMember(input.channel, input.callerAccountId);
  return callerMember?.roomRole === "ADMIN";
}

export function canPinPost(input: ChannelPermissionInput, post: ChatChannelPost): boolean {
  if (!isChannelWritable(input) || post.deleted || !input.callerAccountId) return false;
  if (input.mode === "project") {
    return (
      input.projectRole === "OWNER" &&
      findCallerChannelMember(input.channel, input.callerAccountId) !== null
    );
  }
  const callerMember = findCallerChannelMember(input.channel, input.callerAccountId);
  return callerMember?.roomRole === "ADMIN";
}

export function canReactToPost(input: ChannelPermissionInput, post: ChatChannelPost): boolean {
  return canPublishPost(input) && !post.deleted;
}

export function canSharePost(input: ChannelPermissionInput, post: ChatChannelPost): boolean {
  return canPublishPost(input) && !post.deleted;
}

export function canModerateComments(input: ChannelPermissionInput): boolean {
  if (!input.channel || !input.callerAccountId || !isChannelWritable(input)) return false;
  if (input.mode === "project") {
    return (
      (input.projectRole === "OWNER" || input.projectRole === "ADMIN") &&
      findCallerChannelMember(input.channel, input.callerAccountId) !== null
    );
  }
  const callerMember = findCallerChannelMember(input.channel, input.callerAccountId);
  return callerMember?.roomRole === "ADMIN";
}

export function canArchiveOrRestoreChannel(input: ChannelPermissionInput): boolean {
  if (!input.channel || !input.callerAccountId) return false;
  if (input.mode === "project") {
    if (input.channel.defaultChannel) return false;
    if (input.projectArchived || input.projectRole !== "OWNER") return false;
    return findCallerChannelMember(input.channel, input.callerAccountId) !== null;
  }
  const callerMember = findCallerChannelMember(input.channel, input.callerAccountId);
  return callerMember?.roomRole === "ADMIN";
}

export function canRemoveChannelMember(
  input: ChannelPermissionInput,
  targetMember: ChatChannelMember,
): boolean {
  if (!isChannelWritable(input) || !input.channel || !input.callerAccountId) return false;
  if (input.mode === "project") {
    if (input.projectRole !== "OWNER") return false;
    if (targetMember.accountId === input.callerAccountId) return false;
    if (input.channel.defaultChannel) return false;
    return true;
  }
  const callerMember = findCallerChannelMember(input.channel, input.callerAccountId);
  if (callerMember?.roomRole !== "ADMIN") return false;
  if (targetMember.roomRole === "ADMIN") {
    const adminCount = input.channel.members.filter((m) => m.roomRole === "ADMIN").length;
    if (adminCount <= 1) return false;
  }
  return true;
}

export function countUnicodeCodePoints(value: string): number {
  let count = 0;
  for (const ignored of value) {
    void ignored;
    count += 1;
  }
  return count;
}

export function isChannelOwnerOrAdmin(input: ChannelPermissionInput): boolean {
  if (!input.channel || !input.callerAccountId) return false;
  if (input.mode === "project") {
    return (
      input.projectRole === "OWNER" &&
      findCallerChannelMember(input.channel, input.callerAccountId) !== null
    );
  }
  const callerMember = findCallerChannelMember(input.channel, input.callerAccountId);
  return callerMember?.roomRole === "ADMIN";
}

export function canViewDraftsTab(input: ChannelPermissionInput): boolean {
  if (!input.channel || !input.callerAccountId) return false;
  if (findCallerChannelMember(input.channel, input.callerAccountId) === null) return false;
  if (input.mode === "project" && input.projectRole === "VIEWER") return false;
  return true;
}

export function canManageUnpublishedPost(
  input: ChannelPermissionInput,
  post: ChatChannelPost,
): boolean {
  if (!isChannelWritable(input) || post.deleted || !input.callerAccountId) return false;
  if (post.authorAccountId !== input.callerAccountId) return false;
  const status = post.publicationStatus ?? "PUBLISHED";
  return status === "DRAFT" || status === "SCHEDULED" || status === "PUBLISH_FAILED";
}

export function canDeleteUnpublishedPost(
  input: ChannelPermissionInput,
  post: ChatChannelPost,
): boolean {
  if (!isChannelWritable(input) || post.deleted || !input.callerAccountId) return false;
  if (post.authorAccountId !== input.callerAccountId) return false;
  return (post.publicationStatus ?? "PUBLISHED") !== "PUBLISHING";
}
