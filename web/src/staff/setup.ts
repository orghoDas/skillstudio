import "server-only";

import { and, eq, isNull } from "drizzle-orm";
import { recordAudit } from "@/audit/record";
import { database } from "@/db/client";
import { sessions, staffAuthenticators, users } from "@/db/schema";

/** Makes a verified account the first superuser, or resets a superuser's lost authenticator. */
export async function setupSuperuser(email: string, resetAuthenticator = false) {
  return database().transaction(async (tx) => {
    const admins = await tx.select({ id: users.id }).from(users).where(and(eq(users.role, "admin"), isNull(users.disabledAt))).for("update");
    const [user] = await tx.select().from(users).where(eq(users.email, email.trim().toLowerCase())).for("update");
    if (!user) return "No account uses that email. Sign up in the app first.";
    if (!user.emailVerified || user.disabledAt) return "That account must be active and have a verified email.";
    if (resetAuthenticator) {
      if (user.role !== "admin") return "That account isn’t a superuser. A superuser can reset it in Operations.";
      await tx.delete(staffAuthenticators).where(eq(staffAuthenticators.userId, user.id));
      await tx.update(sessions).set({ mfaVerifiedAt: null }).where(eq(sessions.userId, user.id));
      await recordAudit(tx, { actorId: null, action: "person.authenticator_reset", targetType: "person", targetId: user.id });
      return null;
    }
    if (admins.length) return "A superuser already exists. They can add others in Operations.";
    await tx.update(users).set({ role: "admin" }).where(eq(users.id, user.id));
    await recordAudit(tx, { actorId: null, action: "superuser.created", targetType: "person", targetId: user.id });
    return null;
  });
}
