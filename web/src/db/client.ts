import "server-only";

import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";
import { databaseUrl } from "./url";

const connection = globalThis as typeof globalThis & { skillStudioSql?: ReturnType<typeof postgres> };

export function database() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required to run SkillStudio.");

  // Hosted databases pool connections, and named prepared statements don't survive
  // every pooler. Idle connections close so quiet instances don't hold them.
  connection.skillStudioSql ??= postgres(databaseUrl(url), { max: 5, connect_timeout: 5, idle_timeout: 20, prepare: false });
  return drizzle(connection.skillStudioSql, { schema });
}

export type Database = ReturnType<typeof database>;
