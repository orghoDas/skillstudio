import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { eq } from "drizzle-orm";
import * as authoring from "@/authoring/service";
import { database } from "@/db/client";
import { categories, courses, courseVersions, enrollments, staffGrants, users } from "@/db/schema";
import { enroll, readLesson } from "@/learning/service";
import { listAudit } from "@/staff/people";
import { archive, makeUser } from "./fixtures";

const db = database();
const made: string[] = [];
after(async () => {
  for (const id of made) await archive(id);
  await db.$client.end();
});

const refuses = (work: Promise<unknown>, message: RegExp) => assert.rejects(work, (error: Error) => error instanceof authoring.AuthoringError && message.test(error.message));
const owned = async (userId: string, courseId: string) => (await authoring.getOwnedCourse(userId, courseId))!;

async function reviewer() {
  const user = await makeUser();
  await db.insert(staffGrants).values([{ userId: user.id, permission: "reviews_view" }, { userId: user.id, permission: "reviews_decide" }]);
  return user;
}

async function draft(ownerId?: string) {
  const owner = ownerId ?? (await makeUser({ role: "instructor" })).id;
  const [category] = await db.insert(categories).values({ slug: `test-${randomUUID()}`, name: "Test" }).returning();
  const details = { title: `Course ${randomUUID()}`, summary: "Summary", description: "Description", level: "beginner" as const, artwork: "data" as const, categoryId: category.id };
  const id = await authoring.createCourse(owner, details);
  made.push(id);
  return { id, owner, details };
}

const article = { title: "First lesson", kind: "article" as const, videoUrl: null, isPreview: false, durationMinutes: 7, body: "Read this." };

async function readyDraft(ownerId?: string) {
  const course = await draft(ownerId);
  await authoring.addModule(course.owner, course.id, "Module one");
  const moduleId = (await owned(course.owner, course.id)).modules[0].id;
  const lessonId = await authoring.addLesson(course.owner, course.id, moduleId, "First lesson");
  await authoring.updateLesson(course.owner, course.id, lessonId, article);
  return { ...course, moduleId, lessonId };
}

async function submitted(ownerId?: string) {
  const course = await readyDraft(ownerId);
  await authoring.submitForReview(course.owner, course.id);
  return { ...course, ...await submission(course) };
}
async function submission(course: { owner: string; id: string }) {
  const { version } = await owned(course.owner, course.id);
  return { versionId: version.id, submittedAt: version.submittedAt!.toISOString() };
}

test("only instructors create courses, and only the owner sees or edits one", async () => {
  await refuses(draft((await makeUser()).id), /Only instructors/);
  const course = await readyDraft();
  for (const role of ["instructor", "admin"] as const) {
    const other = await makeUser({ role });
    assert.equal(await authoring.getOwnedCourse(other.id, course.id), null);
    await refuses(authoring.updateDetails(other.id, course.id, course.details), /can’t edit/);
    await refuses(authoring.updateLesson(other.id, course.id, course.lessonId, article), /can’t edit/);
    await refuses(authoring.submitForReview(other.id, course.id), /can’t edit/);
    await db.update(users).set({ role: "student" }).where(eq(users.id, other.id));
  }
  // An owner can't reach into another course by naming its module or lesson.
  const mine = await readyDraft();
  await refuses(authoring.renameModule(mine.owner, mine.id, course.moduleId, "x"), /isn’t part/);
  await refuses(authoring.deleteLesson(mine.owner, mine.id, course.lessonId), /isn’t part/);
  await db.update(users).set({ role: "student" }).where(eq(users.id, mine.owner));
  await refuses(authoring.addModule(mine.owner, mine.id, "x"), /can’t edit/);
});

test("courses with the same or no Latin title get their own address", async () => {
  const course = await draft();
  const slugs = await Promise.all([course.details.title, course.details.title, "বাংলা"].map(async (title) => {
    const id = await authoring.createCourse(course.owner, { ...course.details, title });
    made.push(id);
    return (await owned(course.owner, id)).course.slug;
  }));
  assert.equal(new Set(slugs).size, 3);
  for (const slug of slugs) assert.match(slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
});

test("modules and lessons reorder, and the course length follows its lessons", async () => {
  const course = await readyDraft();
  await authoring.addModule(course.owner, course.id, "Module two");
  const second = await authoring.addLesson(course.owner, course.id, course.moduleId, "Second lesson");
  await authoring.moveLesson(course.owner, course.id, second, "up");
  await authoring.moveLesson(course.owner, course.id, second, "up");
  await authoring.moveModule(course.owner, course.id, course.moduleId, "down");
  let state = await owned(course.owner, course.id);
  assert.deepEqual(state.modules.map((module) => module.title), ["Module two", "Module one"]);
  assert.deepEqual(state.modules[1].lessons.map((lesson) => lesson.title), ["Second lesson", "First lesson"]);
  assert.equal(state.version.durationMinutes, 12);
  await authoring.deleteLesson(course.owner, course.id, second);
  state = await owned(course.owner, course.id);
  assert.equal(state.version.durationMinutes, 7);
  await refuses(authoring.updateLesson(course.owner, course.id, course.lessonId, { ...article, kind: "video", videoUrl: "https://evil.test/x" }), /YouTube or Vimeo/);
});

test("incomplete drafts can't be submitted, and submitted ones can't be edited", async () => {
  const course = await draft();
  await refuses(authoring.submitForReview(course.owner, course.id), /at least one module/);
  const ready = await submitted();
  await refuses(authoring.updateDetails(ready.owner, ready.id, ready.details), /Withdraw/);
  await refuses(authoring.deleteDraft(ready.owner, ready.id), /Withdraw/);
  await authoring.withdrawSubmission(ready.owner, ready.id);
  await authoring.updateDetails(ready.owner, ready.id, ready.details);
});

test("a reviewer returns a course with feedback, then publishes it", async () => {
  const [course, staff, learner] = [await submitted(), await reviewer(), await makeUser()];
  const { slug } = (await owned(course.owner, course.id)).course;
  assert.equal(await enroll(learner.id, slug), false);
  await authoring.decideReview(staff.id, course.versionId, course.submittedAt, { publish: false, feedback: "Add an example." });
  assert.equal((await owned(course.owner, course.id)).version.feedback, "Add an example.");
  await authoring.submitForReview(course.owner, course.id);
  const again = await submission(course);
  await authoring.decideReview(staff.id, again.versionId, again.submittedAt, { publish: true });
  assert.equal(await enroll(learner.id, slug), true);
  assert.deepEqual((await listAudit(1, { targetId: course.id })).items.map((item) => item.action),
    ["course.published", "course.submitted", "course.returned", "course.submitted"]);
});

test("reviews need permission, a different person, and the submission that was read", async () => {
  const staff = await reviewer();
  const course = await submitted();
  const publish = { publish: true } as const;
  const viewer = await makeUser();
  await db.insert(staffGrants).values({ userId: viewer.id, permission: "reviews_view" });
  await refuses(authoring.decideReview(viewer.id, course.versionId, course.submittedAt, publish), /permission/);
  await refuses(authoring.decideReview(course.owner, course.versionId, course.submittedAt, publish), /permission/);
  await db.insert(staffGrants).values({ userId: course.owner, permission: "reviews_decide" });
  await refuses(authoring.decideReview(course.owner, course.versionId, course.submittedAt, publish), /Another reviewer/);

  await authoring.withdrawSubmission(course.owner, course.id);
  await refuses(authoring.decideReview(staff.id, course.versionId, course.submittedAt, publish), /already decided or withdrawn/);
  await authoring.updateLesson(course.owner, course.id, course.lessonId, { ...article, body: "Changed after the reviewer read it." });
  await authoring.submitForReview(course.owner, course.id);
  await refuses(authoring.decideReview(staff.id, course.versionId, course.submittedAt, publish), /resubmitted/);

  const { submittedAt } = await submission(course);
  const results = await Promise.allSettled([publish, { publish: false, feedback: "No" } as const, publish]
    .map((decision) => authoring.decideReview(staff.id, course.versionId, submittedAt, decision)));
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1, "one decision wins");
});

test("a revision leaves current learners alone and reaches new ones when published", async () => {
  const [course, staff, early, late] = [await submitted(), await reviewer(), await makeUser(), await makeUser()];
  await authoring.decideReview(staff.id, course.versionId, course.submittedAt, { publish: true });
  const { slug, publishedAt } = (await owned(course.owner, course.id)).course;
  await enroll(early.id, slug);
  await refuses(authoring.addModule(course.owner, course.id, "x"), /Start a revision/);
  await Promise.all([1, 2].map(() => authoring.startRevision(course.owner, course.id)));
  const revision = await owned(course.owner, course.id);
  assert.equal(revision.version.number, 2);
  assert.notEqual(revision.modules[0].lessons[0].id, course.lessonId);
  await authoring.updateLesson(course.owner, course.id, revision.modules[0].lessons[0].id, { ...article, title: "Rewritten lesson" });
  await refuses(authoring.updateDetails(course.owner, course.id, { ...course.details, categoryId: (await draft()).details.categoryId }), /topic can’t change/);
  await refuses(authoring.archiveCourse(course.owner, course.id), /open revision/);
  assert.equal((await readLesson(late.id, slug, revision.modules[0].lessons[0].id)).access, "missing");

  await authoring.submitForReview(course.owner, course.id);
  const next = await submission(course);
  await authoring.decideReview(staff.id, next.versionId, next.submittedAt, { publish: true });
  await enroll(late.id, slug);
  const versions = await db.select({ userId: enrollments.userId, versionId: enrollments.versionId }).from(enrollments).where(eq(enrollments.courseId, course.id));
  assert.equal(versions.find((row) => row.userId === early.id)?.versionId, course.versionId);
  assert.equal(versions.find((row) => row.userId === late.id)?.versionId, next.versionId);
  assert.deepEqual((await owned(course.owner, course.id)).course.publishedAt, publishedAt);
});

test("deleting a revision keeps the course, deleting a first draft removes it", async () => {
  const [course, staff] = [await submitted(), await reviewer()];
  await authoring.decideReview(staff.id, course.versionId, course.submittedAt, { publish: true });
  await authoring.startRevision(course.owner, course.id);
  assert.equal(await authoring.deleteDraft(course.owner, course.id), false);
  assert.equal((await owned(course.owner, course.id)).version.id, course.versionId);
  await authoring.archiveCourse(course.owner, course.id);
  await refuses(authoring.startRevision(course.owner, course.id), /published course/);

  const first = await readyDraft();
  assert.equal(await authoring.deleteDraft(first.owner, first.id), true);
  assert.equal((await db.select().from(courses).where(eq(courses.id, first.id))).length, 0);
  assert.equal((await db.select().from(courseVersions).where(eq(courseVersions.courseId, first.id))).length, 0);
});
