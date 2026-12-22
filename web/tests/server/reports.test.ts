import assert from "node:assert/strict";
import { after, test } from "node:test";
import { eq } from "drizzle-orm";
import { readAssessment, startAttempt, submitAttempt } from "@/assessments/service";
import { csvCell, learnerPage, learnersCsv, versionReport } from "@/authoring/reports";
import { issueCertificate } from "@/certificates/service";
import { database } from "@/db/client";
import { assessmentQuestions, assessments, enrollments } from "@/db/schema";
import { completeLesson, enroll } from "@/learning/service";
import { addVersion, archive, makeCourse, makeUser, publish } from "./fixtures";

const db = database();
const made: string[] = [];
after(async () => {
  for (const id of made) await archive(id);
  await db.$client.end();
});

test("CSV cells are quoted and can't run as formulas", () => {
  assert.equal(csvCell('Ada "A" Lovelace, Jr.'), '"Ada ""A"" Lovelace, Jr."');
  for (const text of ["=1+1", "+1", "-1", "@SUM(A1)", " =1", "\t=1"]) assert.equal(csvCell(text), `"'${text}"`);
  assert.equal(csvCell(-5), "-5");
  assert.equal(csvCell(null), '""');
});

test("reports count each version's learners, lessons, scores and certificates", async () => {
  const course = await makeCourse(2);
  made.push(course.id);
  const [exam] = await db.insert(assessments).values({ versionId: course.versionId, lessonId: null, passingPercent: 100 }).returning();
  const questions = await db.insert(assessmentQuestions).values([1, 2].map((position) => ({
    assessmentId: exam.id, position, prompt: `Q${position}`, options: ["right", "wrong"], correctOption: 0,
  }))).returning();
  const [ada, bob, gone] = [await makeUser({ name: "=Ada" }), await makeUser({ name: "Bob" }), await makeUser({ name: "Gone" })];
  for (const user of [ada, bob, gone]) await enroll(user.id, course.slug);
  await completeLesson(gone.id, course.lessons[0]);
  await db.update(enrollments).set({ status: "canceled" }).where(eq(enrollments.userId, gone.id));
  await completeLesson(bob.id, course.lessons[0]);
  for (const lesson of course.lessons) await completeLesson(ada.id, lesson);
  for (const second of [1, 0]) {
    await startAttempt(ada.id, exam.id);
    await submitAttempt(ada.id, (await readAssessment(ada.id, exam.id))!.open!.id, { [questions[0].id]: 0, [questions[1].id]: second });
  }
  const [{ id }] = await db.select({ id: enrollments.id }).from(enrollments).where(eq(enrollments.userId, ada.id));
  await issueCertificate(ada.id, id);

  const report = (await versionReport(course.id))!;
  assert.deepEqual([report.version.learners, report.version.recent, report.version.finished, report.version.certificates], [2, 2, 1, 1]);
  assert.deepEqual(report.lessons.map((lesson) => lesson.done), [2, 1], "canceled learners aren't counted");
  const [check] = report.assessments;
  assert.deepEqual([check.attempts, check.learners, check.passed, check.average], [2, 1, 1, 75]);
  assert.deepEqual(check.questions.map((question) => [question.correct, question.attempts]), [[2, 2], [1, 2]]);

  const second = await addVersion(course.id, 2, 1);
  await publish(course.id, second.version.id);
  assert.equal((await versionReport(course.id))!.version.number, 2, "opens on the newest version");
  assert.equal((await versionReport(course.id))!.version.learners, 0);
  assert.equal((await versionReport(course.id, 1))!.version.learners, 2);
  assert.equal((await versionReport(course.id, 99))!.version.number, 2);

  const roster = await learnerPage(course.id, 99);
  assert.deepEqual(roster.items.map((row) => [row.name, row.lessonsDone, row.lessonTotal, row.examBest]), [["Bob", 1, 2, null], ["=Ada", 2, 2, 100]]);
  assert.ok(roster.items[0].lastLesson instanceof Date);
  const lines = (await learnersCsv(course.id)).trimEnd().split("\r\n");
  assert.equal(lines.length, 3);
  assert.match(lines[2], /^"'=Ada",1,"Finished",2,2,100,"\d{4}-\d\d-\d\d","\d{4}-\d\d-\d\d","\d{4}-\d\d-\d\d"$/);
});
