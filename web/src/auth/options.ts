import "server-only";

import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import type { BetterAuthOptions } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { eq } from "drizzle-orm";
import type { Database } from "@/db/client";
import { accounts, rateLimits, sessions, users, verifications } from "@/db/schema";
import { existingAccountEmail, resetPasswordEmail, verifyAddressEmail, type Email } from "@/email/messages";

export const minPasswordLength = 10;

type Settings = {
  db: Database;
  baseURL: string;
  secret: string;
  google?: { clientId: string; clientSecret: string };
  sendEmail: (email: Email) => Promise<void>;
  /** Runs work after the response, so timing doesn't reveal whether an account exists. */
  background?: (work: Promise<unknown>) => void;
  clientAddressHeader: string;
};

const displayName = (name: unknown) =>
  (typeof name === "string" ? name.replace(/\s+/g, " ").trim().slice(0, 80) : "") || "Learner";

export function authOptions(settings: Settings) {
  const { db, sendEmail } = settings;
  return {
    appName: "SkillStudio",
    baseURL: settings.baseURL,
    secret: settings.secret,
    telemetry: { enabled: false },
    database: drizzleAdapter(db, {
      provider: "pg",
      transaction: true,
      schema: { user: users, session: sessions, account: accounts, verification: verifications, rateLimit: rateLimits },
    }),
    user: {
      additionalFields: {
        role: { type: "string", required: false, defaultValue: "student", input: false },
        disabledAt: { type: "date", required: false, input: false, returned: false },
      },
    },
    // Sessions last 30 days from sign-in. They are read from the database on
    // every request, so revoking one takes effect immediately.
    session: { expiresIn: 60 * 60 * 24 * 30, disableSessionRefresh: true },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      autoSignIn: false,
      minPasswordLength,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: 60 * 60,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: ({ user, url }) => sendEmail(resetPasswordEmail(user.email, url)),
      // The reset link proves who owns the inbox and replaces any password set by
      // someone who registered the address first, so it also verifies the address.
      onPasswordReset: async ({ user }) => {
        await db.update(users).set({ emailVerified: true }).where(eq(users.id, user.id));
      },
      onExistingUserSignUp: ({ user }) => sendEmail(existingAccountEmail(user.email, `${settings.baseURL}/forgot-password`)),
    },
    emailVerification: {
      sendOnSignUp: true,
      expiresIn: 60 * 60,
      sendVerificationEmail: ({ user, url }) => sendEmail(verifyAddressEmail(user.email, url)),
    },
    socialProviders: settings.google
      ? { google: { ...settings.google, prompt: "select_account", requireEmailVerification: true } }
      : {},
    account: {
      encryptOAuthTokens: true,
      // Google links to an existing account only when both sides verified the address.
      accountLinking: { enabled: true, trustedProviders: [], requireLocalEmailVerified: true },
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 60,
      customRules: {
        "/get-session": false,
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 600, max: 5 },
        "/change-password": { window: 300, max: 5 },
        "/request-password-reset": { window: 600, max: 5 },
        "/reset-password": { window: 600, max: 10 },
        "/send-verification-email": { window: 600, max: 5 },
      },
    },
    databaseHooks: {
      user: {
        create: { before: async (user) => ({ data: { ...user, name: displayName(user.name) } }) },
        update: {
          before: async (user) => "name" in user ? { data: { ...user, name: displayName(user.name) } } : undefined,
        },
      },
      session: {
        create: {
          before: async (session) => {
            const [user] = await db.select({ disabledAt: users.disabledAt }).from(users).where(eq(users.id, session.userId));
            if (!user || user.disabledAt) return false;
          },
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        // The server decides this; a client can't keep other sessions alive.
        if (ctx.path === "/change-password") {
          return { context: { body: { ...ctx.body, revokeOtherSessions: true } } };
        }
      }),
    },
    onAPIError: { errorURL: "/sign-in" },
    advanced: {
      database: { generateId: "uuid" },
      ipAddress: { ipAddressHeaders: [settings.clientAddressHeader] },
      ...(settings.background && { backgroundTasks: { handler: settings.background } }),
    },
  } satisfies BetterAuthOptions;
}
