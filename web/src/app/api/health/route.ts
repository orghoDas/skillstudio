import { sql } from "drizzle-orm";
import { database } from "@/db/client";

export const dynamic = "force-dynamic";

/** For uptime monitors: 200 when the app can reach its database, otherwise 503. */
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    await database().execute(sql`select 1`);
    return Response.json({ status: "ok" }, { headers });
  } catch (error) {
    // The query error wraps the reason, such as a refused connection.
    const cause = error instanceof Error ? error.cause ?? error : error;
    console.error("Health check failed:", cause instanceof Error ? cause.message || cause.name : "unknown error");
    return Response.json({ status: "unavailable" }, { status: 503, headers });
  }
}
