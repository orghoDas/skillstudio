import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { and, eq, isNull } from "drizzle-orm";
import { database } from "@/db/client";
import { auditEvents, sessions, staffAuthenticators, users } from "@/db/schema";
import { hasFreshMfa, staffPermissions } from "@/staff/permissions";
import { codeAt, hasAuthenticator, pendingAuthenticator, verifyStaffCode } from "@/staff/mfa";
import { changeGrants, changeRole, getPerson, likePattern, listAudit, listPeople, listPersonCourses, resetAuthenticator, setDeactivated, signOutEverywhere } from "@/staff/people";
import { setupSuperuser } from "@/staff/setup";
import { makeUser } from "./fixtures";

const db = database();
const admins: string[] = [];
async function makeAdmin() {
  const admin = await makeUser({ role: "admin" });
  admins.push(admin.id);
  return admin;
}
after(async () => {
  for (const id of admins) await db.update(users).set({ role: "student" }).where(eq(users.id, id));
  await db.$client.end();
});

async function makeSession(userId: string) {
  const [session] = await db.insert(sessions).values({ userId, token: randomUUID(), expiresAt: new Date(Date.now() + 60_000) }).returning();
  return session.id;
}
const step = () => Math.floor(Date.now() / 30_000);

/** An account with a confirmed authenticator. */
async function enrolled() {
  const user = await makeUser();
  const setup = await pendingAuthenticator(user.id, user.email);
  const session = await makeSession(user.id);
  const used = step();
  const result = await verifyStaffCode(user.id, session, await codeAt(setup!.secret, used));
  assert.ok(result.ok && result.recoveryCodes);
  return { user, session, used, secret: setup!.secret, codes: result.recoveryCodes };
}

test("codes match the published TOTP vector", async () => {
  // RFC 6238, SHA-1, time 59: 94287082, shortened to six digits.
  assert.equal(await codeAt("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", 1), "287082");
});

test("an authenticator covers one session, and its codes work once", async () => {
  const { user, session, used, secret, codes } = await enrolled();
  assert.equal(codes.length, 8);
  assert.equal(await hasFreshMfa(session), true);
  assert.equal(await hasAuthenticator(user.id), true);
  assert.equal(await pendingAuthenticator(user.id, user.email), null, "the secret is never shown again");
  const [row] = await db.select().from(staffAuthenticators).where(eq(staffAuthenticators.userId, user.id));
  assert.ok(!row.encryptedSecret.includes(secret) && !row.recoveryHashes.some((hash) => codes.includes(hash)));

  const other = await makeSession(user.id);
  assert.equal(await hasFreshMfa(other), false);
  assert.deepEqual(await verifyStaffCode(user.id, other, await codeAt(secret, used)), { ok: false, reason: "wrong" });
  const results = await Promise.all([1, 2].map(() => verifyStaffCode(user.id, other, codes[0].toLowerCase())));
  assert.equal(results.filter((result) => result.ok).length, 1, "a recovery code works once, even at the same moment");
  assert.equal(await hasFreshMfa(other), true);

  await db.update(sessions).set({ mfaVerifiedAt: new Date(Date.now() - 13 * 3_600_000) }).where(eq(sessions.id, other));
  assert.equal(await hasFreshMfa(other), false, "verification expires");
});

test("a code can't verify someone else's session, and guessing is limited", async () => {
  const { user, secret, used } = await enrolled();
  const stranger = await makeSession((await makeUser()).id);
  await verifyStaffCode(user.id, stranger, await codeAt(secret, used + 1));
  assert.equal(await hasFreshMfa(stranger), false);
  for (let attempt = 0; attempt < 3; attempt++) assert.deepEqual(await verifyStaffCode(user.id, stranger, "nope"), { ok: false, reason: "wrong" });
  assert.deepEqual(await verifyStaffCode(user.id, stranger, "nope"), { ok: false, reason: "limited" });
});

test("only superusers change access, never their own, and only for verified people", async () => {
  const [admin, person, unverified] = [await makeAdmin(), await makeUser(), await makeUser({ emailVerified: false })];
  assert.equal(await changeRole(person.id, unverified.id, "admin"), null);
  assert.equal(await changeRole(admin.id, admin.id, "student"), null);
  assert.equal(await changeRole(admin.id, unverified.id, "instructor"), null);
  assert.equal(await changeGrants(admin.id, unverified.id, ["people_view"]), null);
  assert.equal(await changeRole(admin.id, person.id, "instructor"), true);
  assert.equal(await changeGrants(admin.id, person.id, ["reviews_decide"]), true);
  assert.deepEqual([...(await staffPermissions(db, person.id)).permissions].sort(), ["reviews_decide", "reviews_view"]);
  // Staff permissions don't let someone hand out more.
  assert.equal(await changeGrants(person.id, unverified.id, ["people_view"]), null);
  assert.equal(await changeRole(person.id, admin.id, "student"), null);
  await db.update(users).set({ disabledAt: new Date() }).where(eq(users.id, person.id));
  assert.equal((await staffPermissions(db, person.id)).permissions.size, 0);

  const history = await listAudit(1, { targetId: person.id });
  assert.deepEqual(history.items.map((item) => item.action), ["person.grants_changed", "person.role_changed"]);
  assert.equal(history.items[0].actor, admin.email);
});

test("two superusers can't remove each other", async () => {
  const [a, b] = [await makeAdmin(), await makeAdmin()];
  const results = await Promise.all([changeRole(a.id, b.id, "student"), changeRole(b.id, a.id, "student")]);
  assert.deepEqual(results.sort(), [null, true].sort());
});

test("resetting an authenticator ends verification and starts setup again", async () => {
  const [admin, { user, session, secret }] = [await makeAdmin(), await enrolled()];
  assert.equal(await resetAuthenticator(admin.id, user.id), true);
  assert.equal(await hasFreshMfa(session), false);
  assert.notEqual((await pendingAuthenticator(user.id, user.email))?.secret, secret);
});

test("the audit history can't be changed", async () => {
  const [admin, person] = [await makeAdmin(), await makeUser()];
  await changeRole(admin.id, person.id, "instructor");
  const mine = eq(auditEvents.targetId, person.id);
  const appendOnly = (error: Error) => /append-only/.test(String(error.cause));
  await assert.rejects(db.update(auditEvents).set({ action: "x" }).where(mine), appendOnly);
  await assert.rejects(db.delete(auditEvents).where(mine), appendOnly);
  assert.equal((await listAudit(1, { targetId: person.id })).total, 1);
});

test("people search treats wildcards as text", async () => {
  assert.equal(likePattern("50%_\\"), "%50\\%\\_\\\\%");
  const person = await makeUser({ name: `Under_score ${randomUUID()}` });
  assert.deepEqual((await listPeople(person.name, 99)).items.map((item) => item.id), [person.id]);
  assert.equal((await listPeople(person.name.replace("_", "%"), 1)).total, 0);
  assert.equal(await getPerson(randomUUID()), null);
});

test("support staff can deactivate and sign out ordinary accounts only", async () => {
  const [admin, support, viewer, person] = [await makeAdmin(), await makeUser(), await makeUser(), await makeUser({ emailVerified: false })];
  await changeGrants(admin.id, support.id, ["people_manage"]);
  await changeGrants(admin.id, viewer.id, ["people_view"]);
  assert.deepEqual([...(await staffPermissions(db, support.id)).permissions].sort(), ["people_manage", "people_view"]);
  const sessionsOf = async (userId: string) => (await db.select().from(sessions).where(eq(sessions.userId, userId))).length;
  await makeSession(person.id);
  assert.equal(await setDeactivated(viewer.id, person.id, true, "No"), false);
  assert.equal(await signOutEverywhere(viewer.id, person.id), false);
  for (const target of [support, viewer, admin]) {
    assert.equal(await setDeactivated(support.id, target.id, true, "No"), false, "staff are protected, and nobody acts on themselves");
    assert.equal(await signOutEverywhere(support.id, target.id), false);
  }
  assert.equal(await setDeactivated(admin.id, admin.id, true, "No"), false);

  assert.equal(await signOutEverywhere(support.id, person.id), true);
  assert.equal(await sessionsOf(person.id), 0);
  await makeSession(person.id);
  const results = await Promise.all([1, 2].map(() => setDeactivated(support.id, person.id, true, "Spam")));
  assert.deepEqual(results.sort(), [false, true], "two operators at once record one decision");
  assert.equal(await sessionsOf(person.id), 0);
  assert.equal(await setDeactivated(support.id, person.id, false, "Appealed"), true);
  assert.deepEqual((await listAudit(1, { targetId: person.id })).items.map((item) => [item.action, item.detail.reason]),
    [["person.reactivated", "Appealed"], ["person.deactivated", "Spam"], ["person.signed_out", undefined]]);
  assert.deepEqual(await listPersonCourses(person.id), []);

  // A deactivated operator loses access at once, and a superuser can act on staff.
  assert.equal(await setDeactivated(admin.id, support.id, true, "Left the team"), true);
  assert.equal(await signOutEverywhere(support.id, person.id), false);
});

test("two superusers can't deactivate each other", async () => {
  const [a, b] = [await makeAdmin(), await makeAdmin()];
  const results = await Promise.all([setDeactivated(a.id, b.id, true, "x"), setDeactivated(b.id, a.id, true, "x")]);
  assert.deepEqual(results.sort(), [false, true]);
});

test("audit search combines person, action and dates", async () => {
  const [admin, person] = [await makeAdmin(), await makeUser()];
  await changeRole(admin.id, person.id, "instructor");
  await changeGrants(admin.id, person.id, ["audit_view"]);
  const totals = async (filter: Parameters<typeof listAudit>[1]) => (await listAudit(1, filter)).total;
  assert.equal(await totals({ query: person.email.slice(0, 20).toUpperCase() }), 2);
  assert.equal(await totals({ query: admin.email }), 2, "finds the person who acted too");
  assert.equal(await totals({ query: person.email, action: "person.role_changed" }), 1);
  const [now, hour] = [Date.now(), 3_600_000];
  assert.equal(await totals({ query: person.email, from: new Date(now - hour), before: new Date(now + hour) }), 2);
  assert.equal(await totals({ query: person.email, before: new Date(now - hour) }), 0);
  assert.equal(await totals({ query: "%" + person.email }), 0);
});

test("the setup command makes only the first superuser, from a verified account", async () => {
  const [user, unverified] = [await makeUser(), await makeUser({ emailVerified: false })];
  assert.match(await setupSuperuser("nobody@example.test") ?? "", /No account/);
  assert.match(await setupSuperuser(unverified.email) ?? "", /verified/);
  assert.match(await setupSuperuser(user.email, true) ?? "", /isn’t a superuser/);
  const existing = await db.select({ id: users.id }).from(users).where(and(eq(users.role, "admin"), isNull(users.disabledAt)));
  if (!existing.length) {
    assert.equal(await setupSuperuser(user.email.toUpperCase()), null);
    admins.push(user.id);
  }
  assert.match(await setupSuperuser((await makeUser()).email) ?? "", /already exists/);
});
