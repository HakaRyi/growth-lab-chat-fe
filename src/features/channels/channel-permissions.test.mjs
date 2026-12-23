import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

async function loadTsModule(path) {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
}

const perms = await loadTsModule("./channel-permissions.ts");

function makeMember(accountId, roomRole = "MEMBER", projectRole = "MEMBER") {
  return {
    id: `m-${accountId}`,
    roomId: "chan-1",
    accountId,
    displayName: accountId,
    avatarUrl: null,
    roomRole,
    projectRole,
    status: "ACTIVE",
    addedBy: "owner",
    approvedBy: null,
    lastReadSeq: 0,
    joinedAt: "2026-12-01T00:00:00Z",
  };
}

function makePost(authorAccountId, deleted = false) {
  return {
    postId: "post-1",
    channelId: "chan-1",
    projectId: "proj-1",
    authorAccountId,
    authorDisplayName: authorAccountId,
    authorAvatarUrl: null,
    clientPostId: "client-1",
    title: "Title",
    postCategory: "GENERAL",
    content: "Body",
    sharedPost: null,
    reactionCounts: {},
    myReaction: null,
    deleted,
    editedAt: null,
    deletedAt: deleted ? "2026-12-01T01:00:00Z" : null,
    deletedBy: deleted ? authorAccountId : null,
    createdAt: "2026-12-01T00:00:00Z",
  };
}

test("project role permissions gate channel create, archive, member removal, and post actions", () => {
  const owner = makeMember("owner", "ADMIN", "OWNER");
  const member = makeMember("member", "MEMBER", "MEMBER");
  const viewer = makeMember("viewer", "MEMBER", "VIEWER");
  const channel = {
    defaultChannel: false,
    archivedAt: null,
    members: [owner, member, viewer],
  };

  assert.equal(perms.canCreateChannel("project", "OWNER", false), true);
  assert.equal(perms.canCreateChannel("project", "ADMIN", false), false);
  assert.equal(perms.canCreateChannel("project", "OWNER", true), false);
  assert.equal(perms.canCreateChannel("global", null, false), true);

  const memberPost = makePost("member");
  const viewerInput = { mode: "project", projectRole: "VIEWER", projectArchived: false, channel, callerAccountId: "viewer" };
  assert.equal(perms.canPublishPost(viewerInput), false);
  assert.equal(perms.canReactToPost(viewerInput, memberPost), false);
  assert.equal(perms.canSharePost(viewerInput, memberPost), false);

  const memberInput = { mode: "project", projectRole: "MEMBER", projectArchived: false, channel, callerAccountId: "member" };
  assert.equal(perms.canPublishPost(memberInput), true);
  assert.equal(perms.canEditPost(memberInput, memberPost), true);
  assert.equal(perms.canEditPost(memberInput, makePost("owner")), false);
  assert.equal(perms.canDeletePost(memberInput, makePost("owner")), false);
  assert.equal(perms.canArchiveOrRestoreChannel(memberInput), false);
  assert.equal(perms.canRemoveChannelMember(memberInput, viewer), false);

  const ownerInput = { mode: "project", projectRole: "OWNER", projectArchived: false, channel, callerAccountId: "owner" };
  assert.equal(perms.canDeletePost(ownerInput, memberPost), true);
  assert.equal(perms.canEditPost(ownerInput, memberPost), false);
  assert.equal(perms.canArchiveOrRestoreChannel(ownerInput), true);
  assert.equal(perms.canRemoveChannelMember(ownerInput, member), true);
  assert.equal(perms.canRemoveChannelMember(ownerInput, owner), false);
});

test("default channel and archived channel freeze destructive and write controls", () => {
  const owner = makeMember("owner", "ADMIN", "OWNER");
  const member = makeMember("member", "MEMBER", "MEMBER");

  const defaultChannel = { defaultChannel: true, archivedAt: null, members: [owner, member] };
  const ownerOnDefault = {
    mode: "project",
    projectRole: "OWNER",
    projectArchived: false,
    channel: defaultChannel,
    callerAccountId: "owner",
  };
  assert.equal(perms.canArchiveOrRestoreChannel(ownerOnDefault), false);
  assert.equal(perms.canRemoveChannelMember(ownerOnDefault, member), false);

  const archivedChannel = { defaultChannel: false, archivedAt: "2026-12-01T02:00:00Z", members: [owner, member] };
  const ownerOnArchived = {
    mode: "project",
    projectRole: "OWNER",
    projectArchived: false,
    channel: archivedChannel,
    callerAccountId: "owner",
  };
  assert.equal(perms.canPublishPost(ownerOnArchived), false);
  assert.equal(perms.canArchiveOrRestoreChannel(ownerOnArchived), true);
  assert.equal(perms.canDeletePost(ownerOnArchived, makePost("member")), false);

  const deletedPost = makePost("member", true);
  const activeMember = {
    mode: "project",
    projectRole: "MEMBER",
    projectArchived: false,
    channel: { defaultChannel: false, archivedAt: null, members: [owner, member] },
    callerAccountId: "member",
  };
  assert.equal(perms.canReactToPost(activeMember, deletedPost), false);
  assert.equal(perms.canSharePost(activeMember, deletedPost), false);
});

test("global channel protects sole admin from self-removal and counts emojis by code point", () => {
  const admin = makeMember("admin", "ADMIN", null);
  const member = makeMember("member", "MEMBER", null);
  const channel = { defaultChannel: false, archivedAt: null, members: [admin, member] };

  const adminInput = { mode: "global", projectRole: null, projectArchived: false, channel, callerAccountId: "admin" };
  assert.equal(perms.canRemoveChannelMember(adminInput, admin), false);
  assert.equal(perms.canRemoveChannelMember(adminInput, member), true);
  assert.equal(perms.canArchiveOrRestoreChannel(adminInput), true);
  assert.equal(perms.canManageChannelApprovals(adminInput), true);
  assert.equal(
    perms.canManageChannelApprovals({ ...adminInput, callerAccountId: "member" }),
    false,
  );
  assert.equal(perms.canDeletePost(adminInput, makePost("member")), true);

  assert.equal(perms.countUnicodeCodePoints("🚀"), 1);
  assert.equal(perms.countUnicodeCodePoints("Go 🚀"), 4);
});

test("channel i18n catalog keeps identical non-empty keys across EN and VI", async () => {
  const { enChannel, viChannel } = await loadTsModule("../../lib/i18n/channel-messages.ts");
  const enKeys = Object.keys(enChannel).sort();
  const viKeys = Object.keys(viChannel).sort();
  assert.deepEqual(enKeys, viKeys);
  assert.ok(enKeys.length > 0);
  for (const key of enKeys) {
    assert.ok(enChannel[key] && enChannel[key] !== key, `Missing EN translation for ${key}`);
    assert.ok(viChannel[key] && viChannel[key] !== key, `Missing VI translation for ${key}`);
  }
});

test("canPinPost enforces strictly project OWNER and global ADMIN on writable non-deleted posts", () => {
  const owner = makeMember("owner", "ADMIN", "OWNER");
  const projectAdmin = makeMember("padmin", "MEMBER", "ADMIN");
  const member = makeMember("member", "MEMBER", "MEMBER");
  const channel = { defaultChannel: false, archivedAt: null, members: [owner, projectAdmin, member] };
  const post = makePost("member");

  assert.equal(
    perms.canPinPost(
      { mode: "project", projectRole: "OWNER", projectArchived: false, channel, callerAccountId: "owner" },
      post,
    ),
    true,
  );
  assert.equal(
    perms.canPinPost(
      { mode: "project", projectRole: "ADMIN", projectArchived: false, channel, callerAccountId: "padmin" },
      post,
    ),
    false,
  );
  assert.equal(
    perms.canPinPost(
      { mode: "project", projectRole: "MEMBER", projectArchived: false, channel, callerAccountId: "member" },
      post,
    ),
    false,
  );
  assert.equal(
    perms.canPinPost(
      { mode: "project", projectRole: "OWNER", projectArchived: false, channel, callerAccountId: "owner" },
      makePost("member", true),
    ),
    false,
  );
  assert.equal(
    perms.canPinPost(
      {
        mode: "project",
        projectRole: "OWNER",
        projectArchived: false,
        channel: { ...channel, archivedAt: "2026-12-01T00:00:00Z" },
        callerAccountId: "owner",
      },
      post,
    ),
    false,
  );

  const gAdmin = makeMember("gadmin", "ADMIN", null);
  const gMember = makeMember("gmember", "MEMBER", null);
  const globalChannel = { defaultChannel: false, archivedAt: null, members: [gAdmin, gMember] };
  assert.equal(
    perms.canPinPost(
      { mode: "global", projectRole: null, projectArchived: false, channel: globalChannel, callerAccountId: "gadmin" },
      post,
    ),
    true,
  );
  assert.equal(
    perms.canPinPost(
      { mode: "global", projectRole: null, projectArchived: false, channel: globalChannel, callerAccountId: "gmember" },
      post,
    ),
    false,
  );
});

test("draft and schedule permissions enforce author-only writes and OWNER read-only on ACTION_REQUIRED", () => {
  const owner = makeMember("owner", "ADMIN", "OWNER");
  const member = makeMember("member", "MEMBER", "MEMBER");
  const viewer = makeMember("viewer", "MEMBER", "VIEWER");
  const channel = { defaultChannel: false, archivedAt: null, members: [owner, member, viewer] };

  const ownerInput = { mode: "project", projectRole: "OWNER", projectArchived: false, channel, callerAccountId: "owner" };
  const memberInput = { mode: "project", projectRole: "MEMBER", projectArchived: false, channel, callerAccountId: "member" };
  const viewerInput = { mode: "project", projectRole: "VIEWER", projectArchived: false, channel, callerAccountId: "viewer" };

  assert.equal(perms.canViewDraftsTab(memberInput), true);
  assert.equal(perms.canViewDraftsTab(ownerInput), true);
  assert.equal(perms.canViewDraftsTab(viewerInput), false);

  const memberDraft = { ...makePost("member"), publicationStatus: "DRAFT" };
  assert.equal(perms.canManageUnpublishedPost(memberInput, memberDraft), true);
  assert.equal(perms.canDeleteUnpublishedPost(memberInput, memberDraft), true);
  assert.equal(perms.canManageUnpublishedPost(ownerInput, memberDraft), false);
  assert.equal(perms.canDeleteUnpublishedPost(ownerInput, memberDraft), false);

  const actionRequiredPost = { ...makePost("member"), publicationStatus: "ACTION_REQUIRED" };
  assert.equal(perms.canManageUnpublishedPost(ownerInput, actionRequiredPost), false);
  assert.equal(perms.canDeleteUnpublishedPost(ownerInput, actionRequiredPost), false);
  assert.equal(perms.canManageUnpublishedPost(memberInput, actionRequiredPost), false);
});
