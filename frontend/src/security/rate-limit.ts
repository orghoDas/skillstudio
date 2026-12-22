import "server-only";

import { sql } from "drizzle-orm";
import { database } from "@/db/client";
import { rateLimits } from "@/db/schema";

/** Counts one use of a key in PostgreSQL. Returns false once the window's limit is spent. */
export async function consumeRateLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const expired = sql`${rateLimits.lastRequest} <= ${now - windowMs}`;
  const [row] = await database().insert(rateLimits)
    .values({ key: `app:${key}`, count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${expired} then 1 else ${rateLimits.count} + 1 end`,
        lastRequest: sql`case when ${expired} then ${now} else ${rateLimits.lastRequest} end`,
      },
    })
    .returning({ count: rateLimits.count });
  return row.count <= max;
}
