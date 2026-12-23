import type { Permission } from "./permissions";

export const permissionLabels: Record<Permission, string> = {
  reviews_view: "See articles waiting for review",
  reviews_decide: "Publish or return articles",
  people_view: "Look up people",
  people_manage: "Deactivate accounts and sign people out",
  audit_view: "Read the audit history",
  articles_moderate: "Remove and restore articles, and change who can publish",
  topics_manage: "Add and retire topics",
};

/** Permissions that are no use without another one, which comes with them. */
export const includedPermission: Partial<Record<Permission, Permission>> = { reviews_decide: "reviews_view", people_manage: "people_view" };

/** A set of permissions with the ones they include. */
export const withIncluded = (chosen: Iterable<Permission>) => new Set([...chosen].flatMap((permission) => [permission, includedPermission[permission] ?? permission]));

export const roleLabels = { member: "Member", admin: "Superuser" } as const;

export const formatTime = (date: Date) => new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(date) + " UTC";

/** Names the feedback a reviewer hasn't sent. A new submission of the same version starts empty. */
export const reviewDraft = (staffId: string, versionId: string, submittedAt: Date) => `${staffId}:${versionId}:${submittedAt.getTime()}`;
