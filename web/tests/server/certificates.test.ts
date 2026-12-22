import assert from "node:assert/strict";
import { after, test } from "node:test";
import { inflateSync } from "node:zlib";
import { eq } from "drizzle-orm";
import { submissionProblems } from "@/authoring/service";
import { formatCode, parseCode } from "@/certificates/code";
import { unprintable } from "@/certificates/fonts";
import { certificatePdf } from "@/certificates/pdf";
import { getOwnCertificate, issueCertificate, listCertificates, searchCertificates, setRevoked, verifyCertificate, verifyUrl } from "@/certificates/service";
import { database } from "@/db/client";
import { enrollments, staffGrants, users } from "@/db/schema";
import { completeLesson, enroll } from "@/learning/service";
import { listAudit } from "@/staff/people";
import { archive, makeCourse, makeUser } from "./fixtures";

process.env.BETTER_AUTH_URL ||= "http://localhost:3000";
const db = database();
const made: string[] = [];
after(async () => {
  for (const id of made) await archive(id);
  await db.$client.end();
});

async function finishedCourse(name = "Ada Learner") {
  const [user, course] = [await makeUser({ name }), await makeCourse(1)];
  made.push(course.id);
  await enroll(user.id, course.slug);
  const [{ id: enrollmentId }] = await db.select({ id: enrollments.id }).from(enrollments).where(eq(enrollments.userId, user.id));
  return { user, course, enrollmentId, finish: () => completeLesson(user.id, course.lessons[0]) };
}
async function issued(name?: string) {
  const made = await finishedCourse(name);
  await made.finish();
  assert.deepEqual(await issueCertificate(made.user.id, made.enrollmentId), { ok: true });
  const [{ certificate }] = await listCertificates(made.user.id);
  return { ...made, certificate: certificate! };
}
async function manager() {
  const user = await makeUser();
  await db.insert(staffGrants).values({ userId: user.id, permission: "certificates_manage" });
  return user;
}

test("codes are read the way people type them", () => {
  assert.equal(parseCode(" 0123-4567 89ab-cdef "), "0123456789ABCDEF");
  assert.equal(parseCode("oil1-0000-0000-0000"), "0111000000000000");
  for (const bad of ["", "0123", "0123456789ABCDEFG", "0123456789ABCDEU", "../../etc/passwd"]) assert.equal(parseCode(bad), null);
  assert.equal(formatCode("0123456789ABCDEF"), "0123-4567-89AB-CDEF");
});

test("only the learner who finished gets a certificate, and only one", async () => {
  const { user, enrollmentId, finish } = await finishedCourse();
  assert.deepEqual(await issueCertificate(user.id, enrollmentId), { ok: false });
  await finish();
  const stranger = await makeUser();
  assert.deepEqual(await issueCertificate(stranger.id, enrollmentId), { ok: false });
  await Promise.all(Array.from({ length: 4 }, () => issueCertificate(user.id, enrollmentId)));
  const [{ certificate }] = await listCertificates(user.id);
  assert.equal((await searchCertificates(user.email, 1)).total, 1);
  assert.equal(await getOwnCertificate(stranger.id, certificate!.id), null);
  assert.equal(await getOwnCertificate(user.id, "not-an-id"), null);

  await db.update(users).set({ name: "Someone Else" }).where(eq(users.id, user.id));
  await issueCertificate(user.id, enrollmentId);
  assert.equal((await getOwnCertificate(user.id, certificate!.id))!.learnerName, "Ada Learner", "the issued name is fixed");
});

test("verification shows only what's on the certificate, and nothing once it stops counting", async () => {
  const { user, certificate, enrollmentId } = await issued();
  const valid = await verifyCertificate(formatCode(certificate.code).toLowerCase());
  assert.deepEqual(Object.keys(valid).sort(), ["code", "completedAt", "courseTitle", "learnerName", "state"]);
  assert.deepEqual(await verifyCertificate("0000000000000000"), { state: "missing" });
  await db.update(enrollments).set({ status: "canceled" }).where(eq(enrollments.id, enrollmentId));
  assert.deepEqual(await verifyCertificate(certificate.code), { state: "revoked" });
  assert.equal(await getOwnCertificate(user.id, certificate.id), null);
});

test("revoking needs the permission, blocks the certificate, and is recorded", async () => {
  const { user, certificate, enrollmentId } = await issued();
  const [staff, viewer] = [await manager(), await makeUser()];
  await db.insert(staffGrants).values([{ userId: viewer.id, permission: "people_view" }, { userId: user.id, permission: "certificates_manage" }]);
  assert.equal(await setRevoked(viewer.id, certificate.id, true, "No"), false);
  assert.equal(await setRevoked(user.id, certificate.id, true, "Mine"), false);
  const results = await Promise.all([1, 2].map(() => setRevoked(staff.id, certificate.id, true, "Copied answers")));
  assert.deepEqual(results.sort(), [false, true], "two operators at once record one decision");
  assert.deepEqual(await verifyCertificate(certificate.code), { state: "revoked" });
  assert.equal(await getOwnCertificate(user.id, certificate.id), null);
  await issueCertificate(user.id, enrollmentId);
  assert.deepEqual(await verifyCertificate(certificate.code), { state: "revoked" }, "asking again doesn't undo it");
  assert.equal(await setRevoked(staff.id, certificate.id, false, "Appeal accepted"), true);
  assert.equal((await verifyCertificate(certificate.code)).state, "valid");
  assert.deepEqual((await listAudit(1, { targetId: user.id })).items.map((item) => [item.action, item.detail.reason]),
    [["certificate.restored", "Appeal accepted"], ["certificate.revoked", "Copied answers"]]);
});

test("names that aren't in Latin letters are refused before anything is issued", async () => {
  for (const name of ["Ada O’Neil-Smith Jr.", "Zoë Nguyễn", "Łukasz Żółć", "Zoe\u0308"]) assert.equal(unprintable(name), "", name);
  assert.equal(unprintable("Ada 山田 🎓"), "山田🎓");
  assert.equal(unprintable("Юля"), "Юля");
  const { user, enrollmentId, finish } = await finishedCourse("山田");
  await finish();
  assert.deepEqual(await issueCertificate(user.id, enrollmentId), { ok: false, unprintable: "山田" });
  assert.match(submissionProblems({ title: "Art 🎨", summary: "s", description: "d" }, [], [])[0], /🎨/);
});

test("the PDF is one page, embeds its fonts, and takes the longest names", async () => {
  const draw = (learnerName: string, courseTitle: string) => certificatePdf({
    learnerName, courseTitle, completedAt: new Date(0), issuedAt: new Date(0), code: "0123456789ABCDEF", url: verifyUrl("0123456789ABCDEF"),
  });
  for (const [name, title] of [["Ada", "SQL"], ["Zoë Nguyễn", "SQL"], ["W".repeat(80), "W".repeat(140)], [`${"Word ".repeat(16)}`, "Long title ".repeat(12)]]) {
    const pdf = await draw(name, title);
    const source = pdf.toString("latin1");
    assert.ok(source.startsWith("%PDF-") && source.trimEnd().endsWith("%%EOF"));
    assert.equal(source.match(/\/Type \/Page\b/g)?.length, 1);
    assert.ok(!source.includes("Helvetica"));
    // Every glyph starts inside the page.
    const start = source.indexOf("stream\n", source.indexOf("/FlateDecode")) + 7;
    const content = inflateSync(pdf.subarray(start, source.indexOf("endstream", start))).toString("latin1");
    for (const [, x, y] of content.matchAll(/1 0 0 1 ([\d.-]+) ([\d.-]+) Tm/g)) assert.ok(+x >= 71 && +x < 770 && +y > 28 && +y < 567, `${x} ${y}`);
  }
  assert.ok((await draw("Ada", "SQL")).equals(await draw("Ada", "SQL")), "the same certificate gives the same file");
});
