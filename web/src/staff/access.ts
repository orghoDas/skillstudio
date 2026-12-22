import "server-only";

import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { requireUser } from "@/auth/session";
import { database } from "@/db/client";
import { hasFreshMfa, staffPermissions, type Permission } from "./permissions";

/** Signed-in staff, before the second-factor check. Everyone else sees a 404. */
export const requireStaffAccount = cache(async () => {
  const user = await requireUser();
  const access = await staffPermissions(database(), user.id);
  if (access.permissions.size === 0) notFound();
  return { ...user, ...access };
});

/**
 * Use at the top of every Operations page and action. The second factor belongs
 * to the session, so it applies however the person signed in.
 */
export async function requireStaff(permission?: Permission | "superuser") {
  const staff = await requireStaffAccount();
  if (!await hasFreshMfa(staff.sessionId)) redirect("/ops/verify");
  if (permission === "superuser" ? !staff.superuser : permission && !staff.permissions.has(permission)) notFound();
  return staff;
}
