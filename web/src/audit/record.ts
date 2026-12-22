import "server-only";

import type { Database } from "@/db/client";
import { auditEvents } from "@/db/schema";

export const auditLabels = {
  "superuser.created": "Set up the first superuser",
  "person.role_changed": "Changed a role",
  "person.grants_changed": "Changed staff permissions",
  "person.deactivated": "Deactivated an account",
  "person.reactivated": "Reactivated an account",
  "person.signed_out": "Signed someone out everywhere",
  "person.authenticator_reset": "Reset an authenticator",
  "staff.authenticator_added": "Set up an authenticator",
  "staff.recovery_code_used": "Used a recovery code",
  "course.submitted": "Submitted a course for review",
  "course.withdrawn": "Withdrew a submission",
  "course.published": "Published a course",
  "course.returned": "Returned a course",
  "course.archived": "Archived a course",
  "certificate.revoked": "Revoked a certificate",
  "certificate.restored": "Restored a certificate",
  "learner.attempt_allowed": "Allowed another attempt",
  "article.submitted": "Submitted an article for review",
  "article.submission_withdrawn": "Withdrew an article from review",
  "article.published": "Published an article",
  "article.returned": "Returned an article",
  "article.withdrawn": "Took down their own article",
  "article.republished": "Put their own article back",
  "article.removed": "Removed an article",
  "article.restored": "Restored a removed article",
  "author.trust_changed": "Changed an author’s publishing rights",
} as const;

export type AuditAction = keyof typeof auditLabels;

/** Writes inside the caller's transaction, so a change and its record succeed or fail together. */
export async function recordAudit(tx: Pick<Database, "insert">, event: {
  actorId: string | null; action: AuditAction; targetType: "person" | "course" | "article"; targetId: string;
  detail?: Record<string, string | string[] | number>;
}) {
  await tx.insert(auditEvents).values(event);
}
