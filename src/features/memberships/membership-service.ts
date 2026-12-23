import { apiFetch, bearerHeaders } from "@/src/features/auth/auth-api";
import type { ProjectRole } from "@/src/types/database";

export interface MembershipView {
  id: string;
  accountId: string;
  displayName: string;
  email: string;
  avatarUrl: string | null;
  roleCode: ProjectRole;
  membershipStatus: "ACTIVE" | "REMOVED";
  joinedAt: string | null;
  version: number;
}

export interface MembershipPage {
  items: MembershipView[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
}

export interface MembershipListResult {
  data: MembershipPage;
  source: string;
}

function normalizeMembership(value: unknown): MembershipView {
  const member = (value ?? {}) as Record<string, unknown>;
  const rawRole = typeof member.roleCode === "string" ? member.roleCode : "MEMBER";
  const allowedRoles: ProjectRole[] = ["OWNER", "ADMIN", "MEMBER", "VIEWER"];
  return {
    id: typeof member.id === "string" ? member.id : String(member.accountId ?? ""),
    accountId: String(member.accountId ?? ""),
    displayName: typeof member.displayName === "string" ? member.displayName : "",
    email: typeof member.email === "string" ? member.email : "",
    avatarUrl: typeof member.avatarUrl === "string" ? member.avatarUrl : null,
    roleCode: (allowedRoles as string[]).includes(rawRole) ? (rawRole as ProjectRole) : "MEMBER",
    membershipStatus: member.membershipStatus === "REMOVED" ? "REMOVED" : "ACTIVE",
    joinedAt: typeof member.joinedAt === "string" ? member.joinedAt : null,
    version: typeof member.version === "number" ? member.version : 0,
  };
}

export async function listMemberships(
  projectId: string,
  page = 0,
  size = 50,
  source = "api",
): Promise<MembershipListResult> {
  void page;
  void size;
  const response = await apiFetch(`/api/projects/${encodeURIComponent(projectId)}/members`, {
    cache: "no-store",
    headers: bearerHeaders(),
  });
  if (!response.ok) {
    throw new Error(`Failed to load memberships (${response.status})`);
  }
  const rawBody = await response.json().catch(() => []);
  const rawItems = Array.isArray(rawBody)
    ? rawBody
    : Array.isArray((rawBody as { data?: unknown[] })?.data)
      ? ((rawBody as { data: unknown[] }).data)
      : [];
  const items = rawItems.map(normalizeMembership);
  return {
    data: {
      items,
      page: 0,
      size: items.length,
      totalElements: items.length,
      totalPages: items.length > 0 ? 1 : 0,
      first: true,
      last: true,
    },
    source,
  };
}
