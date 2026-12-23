export type UUID = string;
export type Timestamp = string;
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

// Project membership roles are intentionally separate from system-wide administration.
export type ProjectRole = "OWNER" | "ADMIN" | "MEMBER" | "VIEWER";
export type SystemRole = "ADMIN" | "USER";
export type MembershipStatus = "ACTIVE" | "REMOVED";
export type SprintStatus = "PLANNED" | "ACTIVE" | "COMPLETED";
export type IssueType = "STORY" | "TASK" | "BUG";
export type IssuePriority = "LOW" | "MEDIUM" | "HIGH" | "HIGHEST";
export type IssueReportSource = "CUSTOMER" | "TEAM_DEV";

export type IssueStatus =
  | "TODO"
  | "IN_PROGRESS"
  | "REVIEW"
  | "TESTING"
  | "DONE"
  | "CLOSED";

export interface Account {
  id: UUID;
  email: string;
  password_hash: string;
  display_name: string;
  avatar_url: string | null;
  is_enabled: boolean;
  disabled_at: Timestamp | null;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface RefreshSession {
  id: UUID;
  account_id: UUID;
  token_hash: string;
  issued_at: Timestamp;
  expires_at: Timestamp;
  revoked_at: Timestamp | null;
}

export interface Project {
  id: UUID;
  project_key: string;
  name: string;
  description: string | null;
  creator_account_id: UUID;
  next_issue_number: number;
  archived_at: Timestamp | null;
  archived_by: UUID | null;
  created_at: Timestamp;
  updated_at: Timestamp;
  version: number;
}

export interface ProjectMembership {
  id: UUID;
  project_id: UUID;
  account_id: UUID;
  role_code: ProjectRole;
  membership_status: MembershipStatus;
  invited_by: UUID | null;
  joined_at: Timestamp | null;
  removed_at: Timestamp | null;
  removed_by: UUID | null;
  created_at: Timestamp;
  updated_at: Timestamp;
  version: number;
}

export interface Epic {
  id: UUID;
  project_id: UUID;
  title: string;
  description: string | null;
  created_by: UUID;
  archived_at: Timestamp | null;
  archived_by: UUID | null;
  created_at: Timestamp;
  updated_at: Timestamp;
  version: number;
}

export interface Sprint {
  id: UUID;
  project_id: UUID;
  name: string;
  goal: string | null;
  status_code: SprintStatus;
  planned_start_at: Timestamp | null;
  planned_end_at: Timestamp | null;
  started_at: Timestamp | null;
  completed_at: Timestamp | null;
  created_by: UUID;
  archived_at: Timestamp | null;
  archived_by: UUID | null;
  created_at: Timestamp;
  updated_at: Timestamp;
  version: number;
}

export interface Issue {
  id: UUID;
  project_id: UUID;
  issue_number: number;
  issue_key: string;
  title: string;
  description: string | null;
  issue_type: IssueType;
  priority_code: IssuePriority;
  status_code: IssueStatus;
  reporter_account_id: UUID;
  assignee_account_id: UUID | null;
  epic_id: UUID | null;
  sprint_id: UUID | null;
  parent_issue_id: UUID | null;
  story_points: number | null;
  due_at: Timestamp | null;
  archived_at: Timestamp | null;
  archived_by: UUID | null;
  report_source?: IssueReportSource;
  closed_at?: Timestamp | null;
  created_at: Timestamp;
  updated_at: Timestamp;
  version: number;
}

export interface Comment {
  id: UUID;
  project_id: UUID;
  issue_id: UUID;
  author_account_id: UUID;
  body: string;
  created_at: Timestamp;
}

export interface ActivityHistory {
  id: UUID;
  project_id: UUID;
  actor_account_id: UUID | null;
  action_code: string;
  object_type: string;
  object_id: UUID;
  before_data: JsonValue;
  after_data: JsonValue;
  occurred_at: Timestamp;
}

export interface Attachment {
  id: UUID;
  project_id: UUID;
  issue_id: UUID | null;
  comment_id: UUID | null;
  uploader_account_id: UUID;
  object_path: string;
  original_filename: string;
  content_type: string;
  size_bytes: number;
  archived_at: Timestamp | null;
  archived_by: UUID | null;
  created_at: Timestamp;
}

export interface Notification {
  id: UUID;
  recipient_account_id: UUID;
  actor_account_id: UUID | null;
  project_id: UUID;
  event_type: string;
  entity_type: string;
  entity_id: UUID;
  payload: JsonValue;
  created_at: Timestamp;
  read_at: Timestamp | null;
}

export type AccountSummary = Pick<
  Account,
  "id" | "email" | "display_name" | "avatar_url"
>;

export type CommentResponse = {
  id: string;
  projectId: string;
  issueId: string;
  authorAccountId: string | null;
  authorDisplayName?: string | null;
  authorAvatarUrl?: string | null;
  body: string;
  customerVisible?: boolean;
  createdAt: string;
  updatedAt: string | null;
  attachments: CommentAttachmentResponse[];
};

export type CommentAttachmentResponse = {
  id: string;
  fileName: string;
  contentType: string;
  mediaType: "IMAGE" | "VIDEO" | "FILE";
  sizeBytes: number;
  createdAt: string;
};
