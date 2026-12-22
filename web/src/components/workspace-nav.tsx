import Link from "next/link";
import { requireUser } from "@/auth/session";
import { database } from "@/db/client";
import { staffPermissions } from "@/staff/permissions";

/** Shows only the areas this person can open. Each page still checks access itself. */
export async function WorkspaceNav() {
  const user = await requireUser();
  const staff = await staffPermissions(database(), user.id);
  return (
    <nav className="shell workspace-nav" aria-label="Your workspace">
      <Link href="/learn">Learning</Link>
      <Link href="/saved">Saved</Link>
      <Link href="/certificates">Certificates</Link>
      {user.role !== "student" && <Link href="/studio">Studio</Link>}
      {staff.permissions.size > 0 && <Link href="/ops" prefetch={false}>Operations</Link>}
      <Link href="/account">Account</Link>
    </nav>
  );
}
