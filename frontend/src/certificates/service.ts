import "server-only";

import { randomInt } from "node:crypto";
import { and, count, desc, eq, ilike, or } from "drizzle-orm";
import { recordAudit } from "@/audit/record";
import { database } from "@/db/client";
import { certificates, courses, courseVersions, enrollments, users } from "@/db/schema";
import { isId } from "@/forms/fields";
import { likePattern, pageSize } from "@/staff/people";
import { staffPermissions } from "@/staff/permissions";
import { alphabet, parseCode } from "./code";
import { unprintable } from "./fonts";

const newCode = () => Array.from({ length: 16 }, () => alphabet[randomInt(alphabet.length)]).join("");
const finished = eq(enrollments.status, "completed");

export const verifyUrl = (code: string) => new URL(`/verify/${code}`, process.env.BETTER_AUTH_URL).toString();

/** The learner's finished courses, with the certificate for each one that has been issued. */
export async function listCertificates(userId: string) {
  return database().select({
    enrollmentId: enrollments.id, title: courseVersions.title, slug: courses.slug, completedAt: enrollments.completedAt,
    certificate: { id: certificates.id, code: certificates.code, learnerName: certificates.learnerName, revokedAt: certificates.revokedAt },
  }).from(enrollments)
    .innerJoin(courses, eq(courses.id, enrollments.courseId))
    .innerJoin(courseVersions, eq(courseVersions.id, enrollments.versionId))
    .leftJoin(certificates, eq(certificates.enrollmentId, enrollments.id))
    .where(and(eq(enrollments.userId, userId), finished)).orderBy(desc(enrollments.completedAt));
}

/** Issues the certificate for a finished course under the learner's current name. Safe to repeat. */
export async function issueCertificate(userId: string, enrollmentId: string): Promise<{ ok: true } | { ok: false; unprintable?: string }> {
  return database().transaction(async (tx) => {
    const [row] = await tx.select({ completedAt: enrollments.completedAt, learnerName: users.name, courseTitle: courseVersions.title })
      .from(enrollments)
      .innerJoin(users, eq(users.id, enrollments.userId))
      .innerJoin(courseVersions, eq(courseVersions.id, enrollments.versionId))
      .where(and(eq(enrollments.id, enrollmentId), eq(enrollments.userId, userId), finished)).for("update", { of: enrollments });
    if (!row?.completedAt) return { ok: false };
    const missing = unprintable(row.learnerName + row.courseTitle);
    if (missing) return { ok: false, unprintable: missing };
    await tx.insert(certificates).values({ ...row, completedAt: row.completedAt, enrollmentId, code: newCode() })
      .onConflictDoNothing({ target: certificates.enrollmentId });
    return { ok: true };
  });
}

/** The learner's own certificate, unless it was revoked or the enrollment was canceled. */
export async function getOwnCertificate(userId: string, id: string) {
  if (!isId(id)) return null;
  const [row] = await database().select({ certificate: certificates }).from(certificates)
    .innerJoin(enrollments, eq(enrollments.id, certificates.enrollmentId))
    .where(and(eq(certificates.id, id), eq(enrollments.userId, userId), finished));
  return row && !row.certificate.revokedAt ? row.certificate : null;
}

/** What the public may learn from a code. A certificate that no longer counts reveals nothing about its owner. */
export async function verifyCertificate(input: string) {
  const code = parseCode(input);
  if (!code) return { state: "missing" } as const;
  const [row] = await database().select({
    learnerName: certificates.learnerName, courseTitle: certificates.courseTitle, completedAt: certificates.completedAt,
    revokedAt: certificates.revokedAt, status: enrollments.status,
  }).from(certificates).innerJoin(enrollments, eq(enrollments.id, certificates.enrollmentId)).where(eq(certificates.code, code));
  if (!row) return { state: "missing" } as const;
  if (row.revokedAt || row.status !== "completed") return { state: "revoked" } as const;
  const { learnerName, courseTitle, completedAt } = row;
  return { state: "valid", code, learnerName, courseTitle, completedAt } as const;
}

// Operations

const staffFields = {
  id: certificates.id, code: certificates.code, learnerName: certificates.learnerName, courseTitle: certificates.courseTitle,
  issuedAt: certificates.issuedAt, revokedAt: certificates.revokedAt, userId: users.id, email: users.email, status: enrollments.status,
};

export async function searchCertificates(query: string, page: number) {
  const db = database();
  const code = parseCode(query);
  const pattern = likePattern(query);
  const where = !query ? undefined : or(code ? eq(certificates.code, code) : undefined,
    ilike(certificates.learnerName, pattern), ilike(certificates.courseTitle, pattern), ilike(users.email, pattern));
  const [{ total }] = await db.select({ total: count() }).from(certificates)
    .innerJoin(enrollments, eq(enrollments.id, certificates.enrollmentId)).innerJoin(users, eq(users.id, enrollments.userId)).where(where);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(page, pageCount);
  const items = await db.select(staffFields).from(certificates)
    .innerJoin(enrollments, eq(enrollments.id, certificates.enrollmentId)).innerJoin(users, eq(users.id, enrollments.userId))
    .where(where).orderBy(desc(certificates.issuedAt), desc(certificates.id)).limit(pageSize).offset((current - 1) * pageSize);
  return { items, total, page: current, pageCount };
}

export async function getCertificate(id: string) {
  const [row] = await database().select(staffFields).from(certificates)
    .innerJoin(enrollments, eq(enrollments.id, certificates.enrollmentId)).innerJoin(users, eq(users.id, enrollments.userId))
    .where(eq(certificates.id, id));
  return row ?? null;
}

/** Revokes or restores a certificate. Returns false when refused or already in that state. */
export async function setRevoked(actorId: string, id: string, revoked: boolean, reason: string) {
  return database().transaction(async (tx) => {
    const access = await staffPermissions(tx, actorId);
    if (!access.permissions.has("certificates_manage")) return false;
    const [row] = await tx.select({ code: certificates.code, revokedAt: certificates.revokedAt, userId: enrollments.userId }).from(certificates)
      .innerJoin(enrollments, eq(enrollments.id, certificates.enrollmentId)).where(eq(certificates.id, id)).for("update", { of: certificates });
    if (!row || Boolean(row.revokedAt) === revoked || (row.userId === actorId && !access.superuser)) return false;
    await tx.update(certificates).set({ revokedAt: revoked ? new Date() : null }).where(eq(certificates.id, id));
    await recordAudit(tx, {
      actorId, action: revoked ? "certificate.revoked" : "certificate.restored", targetType: "person", targetId: row.userId, detail: { code: row.code, reason },
    });
    return true;
  });
}
