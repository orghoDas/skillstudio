import "server-only";

import { betterAuth } from "better-auth";
import { after } from "next/server";
import { database } from "@/db/client";
import { sendEmail } from "@/email/send";
import { authOptions } from "./options";

function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required for accounts.`);
  return value;
}

export function googleCredentials() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  return clientId && clientSecret ? { clientId, clientSecret } : undefined;
}

function createAuth() {
  return betterAuth(authOptions({
    db: database(),
    baseURL: required("BETTER_AUTH_URL"),
    secret: required("BETTER_AUTH_SECRET"),
    google: googleCredentials(),
    sendEmail,
    background: (work) => after(() => work),
    // Vercel sets its own header, which clients can't override.
    clientAddressHeader: process.env.VERCEL ? "x-vercel-forwarded-for" : "x-forwarded-for",
  }));
}

let instance: ReturnType<typeof createAuth> | undefined;

/** Created on first use, so a build doesn't need runtime secrets. */
export function auth() {
  return (instance ??= createAuth());
}
