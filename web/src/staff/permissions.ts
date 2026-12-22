import "server-only";

import { and, eq, isNull } from "drizzle-orm";
import { database, type Database } from "@/db/client";
import { permissions, sessions, staffGrants, users } from "@/db/schema";

export type Permission = typeof permissions[number];

export const mfaLifetimeMs = 12 * 60 * 60 * 1000;

/** What a person may do in Operations, from current database state. Superusers may do everything. */
export async function staffPermissions(db: Pick<Database, "select">, userId: string) {
  const [user] = await db.select({ role: users.role }).from(users).where(and(eq(users.id, userId), isNull(users.disabledAt)));
  if (!user) return { superuser: false, permissions: new Set<Permission>() };
  if (user.role === "admin") return { superuser: true, permissions: new Set<Permission>(permissions) };
  const grants = await db.select({ permission: staffGrants.permission }).from(staffGrants).where(eq(staffGrants.userId, userId));
  return { superuser: false, permissions: new Set<Permission>(grants.map((grant) => grant.permission)) };
}

export async function hasFreshMfa(sessionId: string) {
  const [session] = await database().select({ verifiedAt: sessions.mfaVerifiedAt }).from(sessions).where(eq(sessions.id, sessionId));
  return Boolean(session?.verifiedAt && Date.now() - session.verifiedAt.getTime() < mfaLifetimeMs);
}
