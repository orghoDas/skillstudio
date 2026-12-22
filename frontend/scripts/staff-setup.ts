import { loadEnvConfig } from "@next/env";
import { database } from "../src/db/client";
import { setupSuperuser } from "../src/staff/setup";

loadEnvConfig(process.cwd());

const args = process.argv.slice(2);
const email = args.find((value) => !value.startsWith("--"));
const reset = args.includes("--reset-authenticator");

async function main() {
  if (!email) throw new Error("Usage: npm run staff:setup -- you@example.com [--reset-authenticator]");
  const problem = await setupSuperuser(email, reset);
  if (problem) throw new Error(problem);
  console.log(reset ? "Authenticator reset. Open /ops to set up a new one." : "Superuser ready. Sign in and open /ops to set up an authenticator.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}).finally(() => database().$client.end());
