import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { betterAuth } from "better-auth";
import { eq } from "drizzle-orm";
import { authOptions } from "@/auth/options";
import { safeNext } from "@/auth/paths";
import { database } from "@/db/client";
import { accounts, sessions, users } from "@/db/schema";
import type { Email } from "@/email/messages";
import { makeUser } from "./fixtures";

const origin = "http://127.0.0.1:3999";
const sent: Email[] = [];
const options = authOptions({
  db: database(),
  baseURL: origin,
  secret: "server-tests-only-not-a-real-secret-value",
  google: { clientId: "test", clientSecret: "test" },
  sendEmail: async (email) => { sent.push(email); },
  clientAddressHeader: "x-forwarded-for",
});
// Stands in for Google: the "token" is the profile Google would have signed.
const auth = betterAuth({
  ...options,
  socialProviders: {
    google: {
      ...options.socialProviders.google!,
      verifyIdToken: async () => true,
      getUserInfo: async ({ idToken }) => {
        const profile = JSON.parse(idToken!);
        return { user: { id: profile.sub, name: profile.name, email: profile.email, emailVerified: profile.verified }, data: profile };
      },
    },
  },
});
after(() => database().$client.end());

function post(path: string, body: object, headers: Record<string, string> = {}) {
  return auth.handler(new Request(`${origin}/api/auth${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin, "x-forwarded-for": `2001:db8:${randomUUID().slice(0, 4)}:${randomUUID().slice(0, 4)}::1`, ...headers },
    body: JSON.stringify(body),
  }));
}
const google = (email: string, verified = true, sub: string = randomUUID()) =>
  post("/sign-in/social", { provider: "google", idToken: { token: JSON.stringify({ sub, email, verified, name: "Google Person" }) } });
const accountsOf = async (email: string) => database().select({ provider: accounts.providerId, userId: users.id, role: users.role, verified: users.emailVerified })
  .from(users).leftJoin(accounts, eq(accounts.userId, users.id)).where(eq(users.email, email));
const sessionsOf = (userId: string) => database().select().from(sessions).where(eq(sessions.userId, userId));

test("return links can't leave the app", () => {
  assert.equal(safeNext("/courses/a?x=1"), "/courses/a?x=1");
  for (const bad of ["//evil.test", "/\\evil.test", "https://evil.test", "javascript:alert(1)", "/a\\b", "/\t/evil.test", "", undefined, ["/a"]]) {
    assert.equal(safeNext(bad), "/learn");
  }
});

test("Google signs up a verified address as a student", async () => {
  const email = `${randomUUID()}@instructor.com`;
  assert.equal((await google(email)).status, 200);
  const [row] = await accountsOf(email);
  assert.deepEqual([row.provider, row.role, row.verified], ["google", "student", true]);
  assert.equal((await sessionsOf(row.userId)).length, 1);
});

test("Google links to an existing account only when both addresses are verified", async () => {
  const squatted = await makeUser({ emailVerified: false });
  assert.notEqual((await google(squatted.email)).status, 200);
  assert.equal((await sessionsOf(squatted.id)).length, 0);

  const verified = await makeUser();
  assert.notEqual((await google(verified.email, false)).status, 200);
  assert.equal((await sessionsOf(verified.id)).length, 0);
  assert.equal((await google(verified.email)).status, 200);
  assert.equal((await sessionsOf(verified.id)).length, 1);
});

test("an unverified Google address gets no session", async () => {
  const email = `${randomUUID()}@example.test`;
  assert.notEqual((await google(email, false)).status, 200);
  const [row] = await accountsOf(email);
  assert.equal(row ? (await sessionsOf(row.userId)).length : 0, 0);
});

test("a disabled account can't start a session", async () => {
  const user = await makeUser({ disabledAt: new Date() });
  assert.notEqual((await google(user.email)).status, 200);
  assert.equal((await sessionsOf(user.id)).length, 0);
});

test("the owner of a squatted address recovers it by resetting the password", async () => {
  const email = `${randomUUID()}@example.test`;
  const [squatter, owner] = ["squatter-password", "owner-password-1"];
  await post("/sign-up/email", { name: "Squatter", email, password: squatter });
  await post("/request-password-reset", { email, redirectTo: "/reset-password" });
  const link = sent.findLast((mail) => mail.to === email && mail.subject.startsWith("Reset"))!.text.match(/reset-password\/([^?\s]+)/)!;
  assert.equal((await post("/reset-password", { token: link[1], newPassword: owner })).status, 200);
  assert.notEqual((await post("/reset-password", { token: link[1], newPassword: "another-password" })).status, 200, "links work once");
  assert.equal((await post("/sign-in/email", { email, password: squatter })).status, 401);
  assert.equal((await post("/sign-in/email", { email, password: owner })).status, 200);
  assert.equal((await google(email)).status, 200);
});

test("signing up can't choose a role or reveal an existing account", async () => {
  const email = `${randomUUID()}@example.test`;
  const elevated = await post("/sign-up/email", { name: "A", email, password: "long-enough-password", role: "admin", emailVerified: true });
  const [row] = await accountsOf(email);
  if (elevated.status === 200) assert.deepEqual([row.role, row.verified], ["student", false]);
  else assert.equal(row, undefined);

  const known = await makeUser();
  const fresh = await post("/sign-up/email", { name: "A", email: `${randomUUID()}@example.test`, password: "long-enough-password" });
  const taken = await post("/sign-up/email", { name: "A", email: known.email.toUpperCase(), password: "long-enough-password" });
  assert.equal(taken.status, fresh.status);
  assert.deepEqual(Object.keys((await taken.json()).user).sort(), Object.keys((await fresh.json()).user).sort());
  assert.equal(sent.findLast((mail) => mail.to === known.email)?.subject, "You already have a SkillStudio account");
});

test("changing a password always signs out other devices", async () => {
  const email = `${randomUUID()}@example.test`;
  const password = "first-password-1";
  await post("/sign-up/email", { name: "A", email, password });
  await database().update(users).set({ emailVerified: true }).where(eq(users.email, email));
  const cookie = (await post("/sign-in/email", { email, password })).headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
  await post("/sign-in/email", { email, password });
  const [{ userId }] = await accountsOf(email);
  assert.equal((await sessionsOf(userId)).length, 2);
  const change = { currentPassword: password, newPassword: "second-password-2", revokeOtherSessions: false };
  assert.equal((await post("/change-password", change, { cookie, origin: "https://evil.test" })).status, 403);
  assert.equal((await post("/change-password", change, { cookie })).status, 200);
  assert.equal((await sessionsOf(userId)).length, 1);
});

test("sign-in attempts are limited per address", async () => {
  const headers = { "x-forwarded-for": `2001:db8:${randomUUID().slice(0, 4)}:${randomUUID().slice(0, 4)}::1` };
  const statuses = [];
  for (let attempt = 0; attempt < 7; attempt += 1) {
    statuses.push((await post("/sign-in/email", { email: "nobody@example.test", password: "wrong-password" }, headers)).status);
  }
  assert.deepEqual(statuses, [401, 401, 401, 401, 401, 429, 429]);
});
