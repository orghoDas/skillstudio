import { randomUUID } from "node:crypto";
import { loadEnvConfig } from "@next/env";
import { database } from "@/db/client";
import { users } from "@/db/schema";

loadEnvConfig(process.cwd());
process.env.BETTER_AUTH_SECRET ||= "local-server-tests-only-not-a-real-secret";

export async function makeUser(values: Partial<typeof users.$inferInsert> = {}) {
  const [user] = await database().insert(users)
    .values({ name: "Test person", email: `${randomUUID()}@example.test`, emailVerified: true, ...values }).returning();
  return user;
}
