import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { eq } from "drizzle-orm";
import { answersReleased, grade, validAnswers } from "@/assessments/grading";
import { readAssessment, readResult, saveAnswers, startAttempt, submitAttempt } from "@/assessments/service";
import * as authoring from "@/authoring/assessments";
import { AuthoringError, createCourse, decideReview, addLesson, addModule, getOwnedCourse, getReview, startRevision, submitForReview, updateLesson } from "@/authoring/service";
import { database } from "@/db/client";
import { assessmentAttempts, assessmentQuestions, assessments, categories, courses, enrollments, staffGrants } from "@/db/schema";
import { completeLesson, enroll, listLearning, readLesson, resumePath } from "@/learning/service";
import { archive, makeCourse, makeUser } from "./fixtures";

const db = database();
const made: string[] = [];
after(async () => {
  for (const id of made) await archive(id);
  await db.$client.end();
});

type Settings = Partial<typeof assessments.$inferInsert>;
async function addSet(versionId: string, lessonId: string | null, settings: Settings = {}) {
  const [set] = await db.insert(assessments).values({ versionId, lessonId, passingPercent: 100, ...settings }).returning();
  const questions = await db.insert(assessmentQuestions).values([1, 2].map((position) => ({
    assessmentId: set.id, position, prompt: `Q${position}`, options: ["right", "wrong"], correctOption: 0, explanation: "Because",
  }))).returning();
  const answer = (option: number) => Object.fromEntries(questions.map((question) => [question.id, option]));
  return { id: set.id, right: answer(0), wrong: answer(1), questions };
}

/** Two lessons, a quiz on the first, a final exam, and an enrolled learner. */
async function learning(quizSettings?: Settings, examSettings?: Settings) {
  const [user, course] = [await makeUser(), await makeCourse(2)];
  made.push(course.id);
  const quiz = await addSet(course.versionId, course.lessons[0], quizSettings);
  const exam = await addSet(course.versionId, null, examSettings);
  await enroll(user.id, course.slug);
  return { user, course, quiz, exam };
}
async function attempt(userId: string, assessmentId: string, answers: unknown) {
  assert.equal(await startAttempt(userId, assessmentId), true);
  const id = (await readAssessment(userId, assessmentId))!.open!.id;
  assert.equal(await submitAttempt(userId, id, answers), true);
  return id;
}
const expire = (attemptId: string) => db.update(assessmentAttempts).set({ deadline: new Date(Date.now() - 60_000) }).where(eq(assessmentAttempts.id, attemptId));
const statusOf = async (userId: string) => (await listLearning(userId))[0].status;

test("grading ignores answers that don't fit and rounds against the learner", () => {
  const questions = ["a", "b", "c"].map((id) => ({ id, options: ["x", "y"], correctOption: 1 }));
  assert.deepEqual(validAnswers(questions, { a: 1, b: 2, c: "1", d: 1, __proto__: { b: 1 } }), { a: 1 });
  for (const junk of [null, "x", 5, [], undefined]) assert.deepEqual(validAnswers(questions, junk), {});
  assert.equal(grade(questions, { a: 1, b: 1 }, 67).passed, false);
  assert.deepEqual(grade(questions, { a: 1, b: 1 }, 66), { correctCount: 2, questionCount: 3, passed: true });
  assert.equal(grade([], {}, 1).passed, false);
});

test("correct answers stay hidden while another attempt could use them", () => {
  assert.equal(answersReleased("after_finished", false, null), false);
  assert.equal(answersReleased("after_finished", false, 1), false);
  assert.equal(answersReleased("after_finished", false, 0), true);
  assert.equal(answersReleased("after_finished", true, 2), true);
  assert.equal(answersReleased("after_submit", false, 2), true);
  assert.equal(answersReleased("never", true, 0), false);
});

test("a quiz completes its lesson, and the exam opens last and finishes the course", async () => {
  const { user, course, quiz, exam } = await learning();
  assert.equal(await completeLesson(user.id, course.lessons[0]), null, "the quiz can't be skipped");
  assert.equal(await startAttempt(user.id, exam.id), false);
  await attempt(user.id, quiz.id, quiz.wrong);
  assert.equal((await readLesson(user.id, course.slug, course.lessons[1])).access, "locked");
  await attempt(user.id, quiz.id, quiz.right);
  assert.equal((await readLesson(user.id, course.slug, course.lessons[1])).access, "enrolled");
  assert.equal(await startAttempt(user.id, quiz.id), false, "a passed quiz can't be retaken");

  assert.deepEqual(await completeLesson(user.id, course.lessons[1]), { slug: course.slug, finished: false, nextLessonId: undefined, examId: exam.id });
  assert.equal(await statusOf(user.id), "active");
  assert.equal(await resumePath(user.id, course.slug), `/assessments/${exam.id}`);
  await attempt(user.id, exam.id, exam.right);
  assert.equal(await statusOf(user.id), "completed");
});

test("questions appear only during an attempt and never with their answers", async () => {
  const { user, quiz } = await learning();
  const before = await readAssessment(user.id, quiz.id);
  assert.equal(before!.open, null);
  assert.ok(!JSON.stringify(before).includes("Q1"));
  await startAttempt(user.id, quiz.id);
  const during = JSON.stringify(await readAssessment(user.id, quiz.id));
  assert.ok(during.includes("Q1") && !/correctOption|Because/.test(during));

  const first = (await readAssessment(user.id, quiz.id))!.open!.id;
  await submitAttempt(user.id, first, quiz.wrong);
  assert.equal((await readResult(user.id, first))!.review, null);
  const second = await attempt(user.id, quiz.id, quiz.right);
  assert.equal((await readResult(user.id, second))!.review?.[0].explanation, "Because");
});

test("attempts, answers and results belong to one enrolled learner", async () => {
  const { user, course, quiz } = await learning();
  await startAttempt(user.id, quiz.id);
  const id = (await readAssessment(user.id, quiz.id))!.open!.id;
  const [guest, classmate] = [await makeUser(), await makeUser()];
  await enroll(classmate.id, course.slug);
  assert.equal(await readAssessment(guest.id, quiz.id), null);
  assert.equal(await startAttempt(guest.id, quiz.id), false);
  for (const other of [guest, classmate]) {
    assert.equal(await saveAnswers(other.id, id, quiz.right), false);
    assert.equal(await submitAttempt(other.id, id, quiz.right), false);
    assert.equal(await readResult(other.id, id), null);
  }
  await db.update(enrollments).set({ status: "canceled" }).where(eq(enrollments.userId, user.id));
  assert.equal(await submitAttempt(user.id, id, quiz.right), false);
  assert.equal(await readAssessment(user.id, "not-an-id"), null);
});

test("simultaneous starts and submits count once", async () => {
  const { user, quiz } = await learning({ maxAttempts: 2 });
  await Promise.all(Array.from({ length: 4 }, () => startAttempt(user.id, quiz.id)));
  const state = (await readAssessment(user.id, quiz.id))!;
  assert.equal(state.attemptsLeft, 1);
  await Promise.all([submitAttempt(user.id, state.open!.id, quiz.wrong), submitAttempt(user.id, state.open!.id, quiz.wrong)]);
  await submitAttempt(user.id, state.open!.id, quiz.right);
  assert.equal((await readAssessment(user.id, quiz.id))!.passed, false, "a graded attempt can't be changed");
  assert.equal(await saveAnswers(user.id, state.open!.id, quiz.right), false);
});

test("when time runs out, only answers saved in time are graded", async () => {
  const { user, course, quiz } = await learning({ timeLimitMinutes: 10 });
  await startAttempt(user.id, quiz.id);
  const open = (await readAssessment(user.id, quiz.id))!.open!;
  assert.ok(open.remainingMs! > 590_000 && open.remainingMs! <= 600_000);
  await saveAnswers(user.id, open.id, quiz.wrong);
  await expire(open.id);
  assert.equal(await saveAnswers(user.id, open.id, quiz.right), false);
  await submitAttempt(user.id, open.id, quiz.right);
  const late = await readResult(user.id, open.id);
  assert.ok(late && !late.open && late.timedOut && !late.passed);

  await startAttempt(user.id, quiz.id);
  const next = (await readAssessment(user.id, quiz.id))!.open!;
  assert.deepEqual(next.answers, {}, "a new attempt starts empty");
  await saveAnswers(user.id, next.id, quiz.right);
  await expire(next.id);
  assert.equal((await readAssessment(user.id, quiz.id))!.passed, true, "saved answers still count");
  assert.equal((await readLesson(user.id, course.slug, course.lessons[1])).access, "enrolled");
});

test("a learner out of attempts gets one more only from the course owner", async () => {
  const { user, course, quiz } = await learning({ maxAttempts: 1 });
  const [owner, other] = [await makeUser({ role: "instructor" }), await makeUser({ role: "instructor" })];
  await db.update(courses).set({ ownerId: owner.id }).where(eq(courses.id, course.id));
  assert.deepEqual(await authoring.listStuckLearners(db, course.id), []);
  const id = await attempt(user.id, quiz.id, quiz.wrong);
  assert.ok((await readResult(user.id, id))!.review, "no attempts left releases the answers");
  assert.equal(await startAttempt(user.id, quiz.id), false);

  const [stuck] = await authoring.listStuckLearners(db, course.id);
  assert.equal(stuck.userId, user.id);
  await assert.rejects(authoring.allowAttempt(other.id, course.id, quiz.id, stuck.enrollmentId), AuthoringError);
  const results = await Promise.allSettled([1, 2].map(() => authoring.allowAttempt(owner.id, course.id, quiz.id, stuck.enrollmentId)));
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1, "a double click gives one attempt");
  assert.equal((await readResult(user.id, id))!.review, null, "answers hide again");
  await attempt(user.id, quiz.id, quiz.wrong);
  assert.equal(await startAttempt(user.id, quiz.id), false);
  assert.equal((await authoring.listStuckLearners(db, course.id)).length, 1);
});

test("instructors write quizzes in drafts, reviewers see the answers, and revisions copy them", async () => {
  const [owner, other, staff] = [await makeUser({ role: "instructor" }), await makeUser({ role: "instructor" }), await makeUser()];
  await db.insert(staffGrants).values([{ userId: staff.id, permission: "reviews_decide" }]);
  const [category] = await db.insert(categories).values({ slug: `test-${randomUUID()}`, name: "Test" }).returning();
  const id = await createCourse(owner.id, { title: `Quiz ${randomUUID()}`, summary: "S", description: "D", level: "beginner", artwork: "data", categoryId: category.id });
  made.push(id);
  await addModule(owner.id, id, "M");
  const load = async () => (await getOwnedCourse(owner.id, id))!;
  const lessonId = await addLesson(owner.id, id, (await load()).modules[0].id, "L");
  await updateLesson(owner.id, id, lessonId, { title: "L", kind: "article", videoUrl: null, isPreview: false, durationMinutes: 5, body: "Read" });

  const quizId = await authoring.addAssessment(owner.id, id, lessonId);
  assert.equal(await authoring.addAssessment(owner.id, id, lessonId), quizId);
  const examId = await authoring.addAssessment(owner.id, id, null);
  assert.equal(await authoring.addAssessment(owner.id, id, null), examId);
  await assert.rejects(submitForReview(owner.id, id), /Add a question to the quiz.*Add a question to the final exam/);

  const question = { prompt: "First", options: ["a", "b"], correctOption: 1, explanation: "" };
  await assert.rejects(authoring.addQuestion(other.id, id, quizId, question), AuthoringError);
  await authoring.addQuestion(owner.id, id, quizId, question);
  await authoring.addQuestion(owner.id, id, quizId, { ...question, prompt: "Second" });
  await authoring.addQuestion(owner.id, id, examId, question);
  const questionId = (await load()).sets.find((set) => set.id === quizId)!.questions[1].id;
  await authoring.moveQuestion(owner.id, id, quizId, questionId, "up");
  await assert.rejects(authoring.updateQuestion(owner.id, id, examId, questionId, question), /no longer exists/);
  await authoring.updateAssessment(owner.id, id, quizId, { passingPercent: 50, timeLimitMinutes: 5, maxAttempts: 2, answerRelease: "never" });

  await submitForReview(owner.id, id);
  await assert.rejects(authoring.addQuestion(owner.id, id, quizId, question), /Withdraw/);
  const { version } = await load();
  assert.equal((await getReview(version.id))!.sets.flatMap((set) => set.questions).length, 3);
  await decideReview(staff.id, version.id, version.submittedAt!.toISOString(), { publish: true });
  await assert.rejects(authoring.deleteQuestion(owner.id, id, quizId, questionId), /Start a revision/);

  await startRevision(owner.id, id);
  const revision = await load();
  const quiz = revision.sets.find((set) => set.lessonId)!;
  assert.notEqual(quiz.id, quizId);
  assert.equal(quiz.lessonId, revision.modules[0].lessons[0].id);
  assert.deepEqual([quiz.passingPercent, quiz.timeLimitMinutes, quiz.maxAttempts, quiz.answerRelease], [50, 5, 2, "never"]);
  assert.deepEqual(quiz.questions.map((item) => [item.prompt, item.correctOption]), [["Second", 1], ["First", 1]]);
  await authoring.deleteQuestion(owner.id, id, quiz.id, quiz.questions[0].id);
  const original = await db.select().from(assessmentQuestions).where(eq(assessmentQuestions.assessmentId, quizId));
  assert.equal(original.length, 2, "the live version is untouched");
});
