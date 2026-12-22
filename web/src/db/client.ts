import "server-only";

import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const connection = globalThis as typeof globalThis & { skillStudioSql?: ReturnType<typeof postgres> };

export function database() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required to run SkillStudio.");

  connection.skillStudioSql ??= postgres(url, { max: 5, connect_timeout: 5 });
  return drizzle(connection.skillStudioSql, { schema });
}

export type Database = ReturnType<typeof database>;
