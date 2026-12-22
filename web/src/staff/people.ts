import "server-only";

import { and, asc, count, desc, eq, gte, ilike, lt, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { recordAudit, type AuditAction } from "@/audit/record";
import { database, type Database } from "@/db/client";
import {
  auditEvents, courses, courseVersions, enrollments, lessonCompletions, permissions, sessions, staffAuthenticators, staffGrants, userRole, users,
} from "@/db/schema";
import { withIncluded } from "./labels";
import { staffPermissions, type Permission } from "./permissions";

export type Role = typeof userRole.enumValues[number];
export const pageSize = 25;
type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

export const likePattern = (query: string) => `%${query.replace(/[\\%_]/g, "\\$&")}%`;

export async function listPeople(query: string, page: number) {
  const db = database();
  const where = query ? or(ilike(users.email, likePattern(query)), ilike(users.name, likePattern(query))) : undefined;
  const [{ total }] = await db.select({ total: count() }).from(users).where(where);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(page, pageCount);
  const items = await db.select({ id: users.id, name: users.name, email: users.email, role: users.role, disabledAt: users.disabledAt })
    .from(users).where(where).orderBy(asc(users.email)).limit(pageSize).offset((current - 1) * pageSize);
  return { items, total, page: current, pageCount };
}

export async function getPerson(id: string) {
  const db = database();
  const [person] = await db.select({
    id: users.id, name: users.name, email: users.email, role: users.role,
    emailVerified: users.emailVerified, disabledAt: users.disabledAt, createdAt: users.createdAt,
    authenticatorAt: staffAuthenticators.confirmedAt,
  }).from(users).leftJoin(staffAuthenticators, eq(staffAuthenticators.userId, users.id)).where(eq(users.id, id));
  if (!person) return null;
  const grants = await db.select({ permission: staffGrants.permission }).from(staffGrants).where(eq(staffGrants.userId, id));
  return { ...person, grants: grants.map((grant) => grant.permission) };
}

/**
 * Runs a change to someone else's access. Superusers can't change their own, and
 * the lock on every superuser stops two of them from removing each other at once,
 * so at least one always remains.
 */
async function changePerson<T>(actorId: string, targetId: string, change: (tx: Transaction, target: { role: Role }) => Promise<T>) {
  if (actorId === targetId) return null;
  return database().transaction(async (tx) => {
    await tx.select({ id: users.id }).from(users).where(eq(users.role, "admin")).orderBy(asc(users.id)).for("update");
    if (!(await staffPermissions(tx, actorId)).superuser) return null;
    const [target] = await tx.select({ role: users.role, verified: users.emailVerified }).from(users).where(eq(users.id, targetId)).for("update");
    return target?.verified ? change(tx, target) : null;
  });
}

export async function changeRole(actorId: string, targetId: string, role: Role) {
  return changePerson(actorId, targetId, async (tx, target) => {
    if (target.role !== role) {
      await tx.update(users).set({ role }).where(eq(users.id, targetId));
      await tx.update(sessions).set({ mfaVerifiedAt: null }).where(eq(sessions.userId, targetId));
      await recordAudit(tx, { actorId, action: "person.role_changed", targetType: "person", targetId, detail: { from: target.role, to: role } });
    }
    return true;
  });
}

export async function changeGrants(actorId: string, targetId: string, next: Permission[]) {
  return changePerson(actorId, targetId, async (tx) => {
    const chosen = withIncluded(next);
    const wanted = permissions.filter((permission) => chosen.has(permission));
    const rows = await tx.select({ permission: staffGrants.permission }).from(staffGrants).where(eq(staffGrants.userId, targetId));
    const before = permissions.filter((permission) => rows.some((row) => row.permission === permission));
    if (before.join() === wanted.join()) return true;
    await tx.delete(staffGrants).where(eq(staffGrants.userId, targetId));
    if (wanted.length) await tx.insert(staffGrants).values(wanted.map((permission) => ({ userId: targetId, permission })));
    await recordAudit(tx, { actorId, action: "person.grants_changed", targetType: "person", targetId, detail: { from: before, to: wanted } });
    return true;
  });
}

/** For a colleague who lost their device and recovery codes. They set up a new one next time. */
export async function resetAuthenticator(actorId: string, targetId: string) {
  return changePerson(actorId, targetId, async (tx) => {
    await tx.delete(staffAuthenticators).where(eq(staffAuthenticators.userId, targetId));
    await tx.update(sessions).set({ mfaVerifiedAt: null }).where(eq(sessions.userId, targetId));
    await recordAudit(tx, { actorId, action: "person.authenticator_reset", targetType: "person", targetId });
    return true;
  });
}

/**
 * Runs a support action on someone's account. Only superusers may act on staff,
 * nobody on themselves, so an active superuser always remains.
 */
async function supportPerson(actorId: string, targetId: string, change: (tx: Transaction, target: { disabledAt: Date | null }) => Promise<boolean>) {
  if (actorId === targetId) return false;
  return database().transaction(async (tx) => {
    await tx.select({ id: users.id }).from(users).where(eq(users.role, "admin")).orderBy(asc(users.id)).for("update");
    const actor = await staffPermissions(tx, actorId);
    const [target] = await tx.select({ role: users.role, disabledAt: users.disabledAt }).from(users).where(eq(users.id, targetId)).for("update");
    if (!target || !actor.permissions.has("people_manage")) return false;
    const [grant] = await tx.select({ permission: staffGrants.permission }).from(staffGrants).where(eq(staffGrants.userId, targetId)).limit(1);
    if ((target.role === "admin" || grant) && !actor.superuser) return false;
    return change(tx, target);
  });
}

/** Deactivating ends every session at once and blocks sign-in. Courses, progress and certificates stay. */
export async function setDeactivated(actorId: string, targetId: string, deactivated: boolean, reason: string) {
  return supportPerson(actorId, targetId, async (tx, target) => {
    if (Boolean(target.disabledAt) === deactivated) return false;
    await tx.update(users).set({ disabledAt: deactivated ? new Date() : null }).where(eq(users.id, targetId));
    if (deactivated) await tx.delete(sessions).where(eq(sessions.userId, targetId));
    await recordAudit(tx, { actorId, action: deactivated ? "person.deactivated" : "person.reactivated", targetType: "person", targetId, detail: { reason } });
    return true;
  });
}

/** For a lost device or a stolen session. */
export async function signOutEverywhere(actorId: string, targetId: string) {
  return supportPerson(actorId, targetId, async (tx) => {
    await tx.delete(sessions).where(eq(sessions.userId, targetId));
    await recordAudit(tx, { actorId, action: "person.signed_out", targetType: "person", targetId });
    return true;
  });
}

/** What support staff see of someone's learning: courses and progress, not notes or answers. */
export async function listPersonCourses(userId: string) {
  const db = database();
  const done = db.select({ enrollmentId: lessonCompletions.enrollmentId, done: count().as("done") })
    .from(lessonCompletions).groupBy(lessonCompletions.enrollmentId).as("done_lessons");
  return db.select({
    id: enrollments.id, title: courseVersions.title, status: enrollments.status, enrolledAt: enrollments.enrolledAt,
    done: sql<number>`coalesce(${done.done}, 0)`.mapWith(Number),
  }).from(enrollments).innerJoin(courseVersions, eq(courseVersions.id, enrollments.versionId)).leftJoin(done, eq(done.enrollmentId, enrollments.id))
    .where(eq(enrollments.userId, userId)).orderBy(desc(enrollments.enrolledAt)).limit(100);
}

export type AuditFilter = { targetId?: string; action?: AuditAction; query?: string; from?: Date; before?: Date };

export async function listAudit(page: number, { targetId, action, query, from, before }: AuditFilter = {}) {
  const db = database();
  const actor = alias(users, "actor");
  const target = alias(users, "target");
  const pattern = query && likePattern(query);
  const where = and(
    targetId ? eq(auditEvents.targetId, targetId) : undefined,
    action ? eq(auditEvents.action, action) : undefined,
    from ? gte(auditEvents.createdAt, from) : undefined,
    before ? lt(auditEvents.createdAt, before) : undefined,
    pattern ? or(ilike(actor.email, pattern), ilike(target.email, pattern), ilike(courses.slug, pattern)) : undefined,
  );
  const [{ total }] = await db.select({ total: count() }).from(auditEvents)
    .leftJoin(actor, eq(actor.id, auditEvents.actorId))
    .leftJoin(target, eq(target.id, auditEvents.targetId))
    .leftJoin(courses, eq(courses.id, auditEvents.targetId)).where(where);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(page, pageCount);
  const items = await db.select({
    id: auditEvents.id, action: auditEvents.action, detail: auditEvents.detail, createdAt: auditEvents.createdAt,
    actor: actor.email, person: target.email, course: courses.slug,
  }).from(auditEvents)
    .leftJoin(actor, eq(actor.id, auditEvents.actorId))
    .leftJoin(target, eq(target.id, auditEvents.targetId))
    .leftJoin(courses, eq(courses.id, auditEvents.targetId))
    .where(where).orderBy(desc(auditEvents.createdAt), desc(auditEvents.id)).limit(pageSize).offset((current - 1) * pageSize);
  return { items, total, page: current, pageCount };
}
