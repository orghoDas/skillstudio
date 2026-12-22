import "server-only";

import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { database } from "@/db/client";
import { users } from "@/db/schema";
import { safeNext, withNext } from "./paths";
import { auth } from "./server";

/** The signed-in user, with role and status read from the database on each request. */
export const currentUser = cache(async () => {
  const requestHeaders = await headers();
  if (!requestHeaders.get("cookie")?.includes("better-auth.")) return null;
  const session = await auth().api.getSession({ headers: requestHeaders });
  if (!session) return null;
  const [user] = await database()
    .select({ id: users.id, name: users.name, email: users.email, role: users.role, disabledAt: users.disabledAt })
    .from(users).where(eq(users.id, session.user.id));
  if (!user || user.disabledAt) return null;
  return { id: user.id, name: user.name, email: user.email, role: user.role, sessionId: session.session.id };
});

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof currentUser>>>;

/** Use at the top of every signed-in page. Guests go to sign-in and come back. */
export async function requireUser() {
  const user = await currentUser();
  if (user) return user;
  const path = safeNext((await headers()).get("x-skillstudio-path"));
  redirect(withNext("/sign-in", path));
}
