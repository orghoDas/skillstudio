import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { and, eq } from "drizzle-orm";
import { database } from "@/db/client";
import { enrollments, lessonCompletions, lessonNotes } from "@/db/schema";
import { resumeLesson, unlockedLessons } from "@/learning/progression";
import { completeLesson, enroll, listLearning, listSaved, readLesson, resumePath, saveNote, setBookmark } from "@/learning/service";
import { videoEmbedUrl } from "@/learning/video";
import { consumeRateLimit } from "@/security/rate-limit";
import { addVersion, archive, makeCourse, makeUser, publish } from "./fixtures";

const made: string[] = [];
async function course(lessonCount?: number) {
  const result = await makeCourse(lessonCount);
  made.push(result.id);
  return result;
}
after(async () => {
  for (const id of made) await archive(id);
  await database().$client.end();
});

const enrollmentOf = async (userId: string, courseId: string) =>
  (await database().select().from(enrollments).where(and(eq(enrollments.userId, userId), eq(enrollments.courseId, courseId))));

test("lessons unlock in order and previews stay open", () => {
  const steps = ["a", "b", "c", "d"].map((id) => ({ id, isPreview: id === "d" }));
  assert.deepEqual([...unlockedLessons(steps, new Set())], ["a", "d"]);
  assert.deepEqual([...unlockedLessons(steps, new Set(["a"]))], ["a", "b", "d"]);
  // A finished lesson stays open even if one before it isn't finished.
  assert.deepEqual([...unlockedLessons(steps, new Set(["c"]))], ["a", "c", "d"]);
  assert.equal(resumeLesson(steps, new Set(["a"]))?.id, "b");
  assert.equal(resumeLesson(steps, new Set(["a", "b", "c", "d"]))?.id, "a");
});

test("only known video hosts become embeds", () => {
  assert.equal(videoEmbedUrl("https://www.youtube.com/watch?v=aqz-KE-bpKQ"), "https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ");
  assert.equal(videoEmbedUrl("https://youtu.be/aqz-KE-bpKQ"), "https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ");
  assert.equal(videoEmbedUrl("https://player.vimeo.com/video/123456"), "https://player.vimeo.com/video/123456");
  for (const bad of ["javascript:alert(1)", "http://youtube.com/watch?v=aqz-KE-bpKQ", "https://youtube.com.evil.test/watch?v=aqz-KE-bpKQ",
    "https://youtube.com/watch?v=../../x", "https://example.test/a.mp4", "nonsense", null]) assert.equal(videoEmbedUrl(bad), null);
});

test("enrolling twice at once creates one enrollment, and unpublished courses refuse", async () => {
  const [user, item] = [await makeUser(), await course()];
  assert.deepEqual(await Promise.all(Array.from({ length: 5 }, () => enroll(user.id, item.slug))), Array(5).fill(true));
  assert.equal((await enrollmentOf(user.id, item.id)).length, 1);
  assert.equal(await enroll(user.id, "unpublished-instructor-workshop"), false);
  assert.equal(await enroll(user.id, "archived-catalog-workshop"), false);
});

test("a canceled enrollment loses access and enrolling again restores it with its progress", async () => {
  const [user, item] = [await makeUser(), await course()];
  await enroll(user.id, item.slug);
  await completeLesson(user.id, item.lessons[0]);
  await database().update(enrollments).set({ status: "canceled" }).where(eq(enrollments.userId, user.id));
  assert.equal((await readLesson(user.id, item.slug, item.lessons[1])).access, "enroll");
  assert.equal(await completeLesson(user.id, item.lessons[1]), null);
  await enroll(user.id, item.slug);
  assert.equal(await resumePath(user.id, item.slug), `/courses/${item.slug}/lessons/${item.lessons[1]}`);
});

test("guests read previews only, and learners can't skip ahead", async () => {
  const [user, item] = [await makeUser(), await course()];
  assert.equal((await readLesson(null, item.slug, item.lessons[0])).access, "preview");
  for (const viewer of [null, user.id]) {
    const denied = await readLesson(viewer, item.slug, item.lessons[1]);
    assert.deepEqual(denied, { access: "enroll" });
  }
  await enroll(user.id, item.slug);
  assert.deepEqual(await readLesson(user.id, item.slug, item.lessons[2]), { access: "locked" });
  assert.equal(await completeLesson(user.id, item.lessons[2]), null);
  assert.equal(await saveNote(user.id, item.lessons[2], "early"), false);
  assert.equal(await setBookmark(user.id, item.lessons[2], true), false);
  assert.equal((await readLesson(user.id, item.slug, randomUUID())).access, "missing");
  assert.equal((await readLesson(user.id, item.slug, "not-an-id")).access, "missing");
  assert.equal((await readLesson(user.id, "typescript-for-real-projects", item.lessons[0])).access, "missing");
});

test("one learner can't touch or see another learner's records", async () => {
  const [owner, other, item] = [await makeUser(), await makeUser(), await course()];
  await enroll(owner.id, item.slug);
  await saveNote(owner.id, item.lessons[0], "Private note");
  await setBookmark(owner.id, item.lessons[0], true);
  assert.equal(await completeLesson(other.id, item.lessons[0]), null);
  assert.equal(await saveNote(other.id, item.lessons[0], "Overwrite"), false);
  await enroll(other.id, item.slug);
  const view = await readLesson(other.id, item.slug, item.lessons[0]);
  assert.ok(view.access === "enrolled" && view.note === "" && !view.bookmarked);
  assert.deepEqual(await listSaved(other.id), { bookmarks: [], notes: [], wishlist: [] });
  assert.equal((await listSaved(owner.id)).notes[0].body, "Private note");
  assert.equal((await listLearning(other.id))[0].completed, 0);
  await saveNote(owner.id, item.lessons[0], "");
  assert.equal((await database().select().from(lessonNotes).where(eq(lessonNotes.lessonId, item.lessons[0]))).length, 0);
});

test("finishing the last lessons in two tabs completes the course once", async () => {
  const [user, item] = [await makeUser(), await course(2)];
  await enroll(user.id, item.slug);
  // Make both lessons open at once, as with a preview lesson.
  const [enrollment] = await enrollmentOf(user.id, item.id);
  await completeLesson(user.id, item.lessons[0]);
  await database().delete(lessonCompletions).where(eq(lessonCompletions.enrollmentId, enrollment.id));
  await database().insert(lessonCompletions).values({ enrollmentId: enrollment.id, lessonId: item.lessons[1] });
  const results = await Promise.all([completeLesson(user.id, item.lessons[0]), completeLesson(user.id, item.lessons[0]), completeLesson(user.id, item.lessons[1])]);
  assert.ok(results.some((result) => result?.finished));
  const [done] = await enrollmentOf(user.id, item.id);
  assert.equal(done.status, "completed");
  assert.ok(done.completedAt);
  const completedAt = done.completedAt;
  await completeLesson(user.id, item.lessons[0]);
  assert.deepEqual((await enrollmentOf(user.id, item.id))[0].completedAt, completedAt);
});

test("learners keep their version after a revision, and archived courses stay open to them", async () => {
  const [early, late, item] = [await makeUser(), await makeUser(), await course(2)];
  await enroll(early.id, item.slug);
  const second = await addVersion(item.id, 2, 3);
  await publish(item.id, second.version.id);
  await enroll(late.id, item.slug);
  assert.equal(await resumePath(early.id, item.slug), `/courses/${item.slug}/lessons/${item.lessons[0]}`);
  assert.equal(await resumePath(late.id, item.slug), `/courses/${item.slug}/lessons/${second.lessons[0]}`);
  await enroll(early.id, item.slug);
  assert.equal((await enrollmentOf(early.id, item.id))[0].versionId, item.versionId);
  // The old version's preview is no longer public.
  assert.equal((await readLesson(null, item.slug, item.lessons[0])).access, "missing");
  assert.equal((await readLesson(late.id, item.slug, item.lessons[0])).access, "missing");

  await archive(item.id);
  assert.equal((await readLesson(early.id, item.slug, item.lessons[0])).access, "enrolled");
  assert.equal((await readLesson(null, item.slug, second.lessons[0])).access, "missing");
  assert.equal(await enroll((await makeUser()).id, item.slug), false);
});

test("the database rejects an enrollment pointing at another course's version", async () => {
  const [user, one, two] = [await makeUser(), await course(), await course()];
  await assert.rejects(database().insert(enrollments).values({ userId: user.id, courseId: one.id, versionId: two.versionId }));
});

test("rate limits hold under concurrent use and reset after the window", async () => {
  const key = randomUUID();
  const results = await Promise.all(Array.from({ length: 12 }, () => consumeRateLimit(key, 5, 60_000)));
  assert.equal(results.filter(Boolean).length, 5);
  const short = randomUUID();
  assert.equal(await consumeRateLimit(short, 1, 50), true);
  assert.equal(await consumeRateLimit(short, 1, 50), false);
  await new Promise((resolve) => setTimeout(resolve, 80));
  assert.equal(await consumeRateLimit(short, 1, 50), true);
});
