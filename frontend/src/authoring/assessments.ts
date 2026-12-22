import "server-only";

import { and, asc, count, eq, gte, isNotNull, lt, max, or, sql } from "drizzle-orm";
import { recordAudit } from "@/audit/record";
import { database, type Database } from "@/db/client";
import {
  assessmentAttempts, assessmentQuestions, assessments, attemptAllowances, courseVersions, enrollments, lessons, users,
} from "@/db/schema";
import { lockDraft, lockOwned, ownLesson, refuse, swap, type Transaction } from "./service";

export type AssessmentSettings = Pick<typeof assessments.$inferSelect, "passingPercent" | "timeLimitMinutes" | "maxAttempts" | "answerRelease">;
export type QuestionDetails = Pick<typeof assessmentQuestions.$inferSelect, "prompt" | "options" | "correctOption" | "explanation">;

async function ownAssessment(tx: Transaction, userId: string, courseId: string, assessmentId: string) {
  const { version } = await lockDraft(tx, userId, courseId);
  const [assessment] = await tx.select().from(assessments).where(and(eq(assessments.id, assessmentId), eq(assessments.versionId, version.id)));
  return assessment ?? refuse("That quiz or exam isn’t part of this draft.");
}

/** Adds a lesson's quiz, or the final exam without a lesson. Returns the existing one if there is one. */
export async function addAssessment(userId: string, courseId: string, lessonId: string | null) {
  return database().transaction(async (tx) => {
    const { version } = await lockDraft(tx, userId, courseId);
    if (lessonId) await ownLesson(tx, version.id, lessonId);
    await tx.insert(assessments).values({ versionId: version.id, lessonId }).onConflictDoNothing();
    const [assessment] = await tx.select({ id: assessments.id }).from(assessments)
      .where(and(eq(assessments.versionId, version.id), sql`${assessments.lessonId} is not distinct from ${lessonId}::uuid`));
    return assessment.id;
  });
}

export async function updateAssessment(userId: string, courseId: string, assessmentId: string, settings: AssessmentSettings) {
  await database().transaction(async (tx) => {
    await ownAssessment(tx, userId, courseId, assessmentId);
    await tx.update(assessments).set(settings).where(eq(assessments.id, assessmentId));
  });
}

export async function deleteAssessment(userId: string, courseId: string, assessmentId: string) {
  await database().transaction(async (tx) => {
    await ownAssessment(tx, userId, courseId, assessmentId);
    await tx.delete(assessments).where(eq(assessments.id, assessmentId));
  });
}

export async function addQuestion(userId: string, courseId: string, assessmentId: string, details: QuestionDetails) {
  await database().transaction(async (tx) => {
    await ownAssessment(tx, userId, courseId, assessmentId);
    const [{ total, last }] = await tx.select({ total: count(), last: max(assessmentQuestions.position) }).from(assessmentQuestions).where(eq(assessmentQuestions.assessmentId, assessmentId));
    if (total >= 100) refuse("A quiz or exam can have up to 100 questions.");
    await tx.insert(assessmentQuestions).values({ ...details, assessmentId, position: (last ?? 0) + 1 });
  });
}

const thisQuestion = (assessmentId: string, questionId: string) => and(eq(assessmentQuestions.id, questionId), eq(assessmentQuestions.assessmentId, assessmentId));

export async function updateQuestion(userId: string, courseId: string, assessmentId: string, questionId: string, details: QuestionDetails) {
  await database().transaction(async (tx) => {
    await ownAssessment(tx, userId, courseId, assessmentId);
    const changed = await tx.update(assessmentQuestions).set(details).where(thisQuestion(assessmentId, questionId)).returning({ id: assessmentQuestions.id });
    if (!changed.length) refuse("That question no longer exists.");
  });
}

export async function deleteQuestion(userId: string, courseId: string, assessmentId: string, questionId: string) {
  await database().transaction(async (tx) => {
    await ownAssessment(tx, userId, courseId, assessmentId);
    await tx.delete(assessmentQuestions).where(thisQuestion(assessmentId, questionId));
  });
}

export async function moveQuestion(userId: string, courseId: string, assessmentId: string, questionId: string, direction: "up" | "down") {
  await database().transaction(async (tx) => {
    await ownAssessment(tx, userId, courseId, assessmentId);
    const rows = await tx.select({ id: assessmentQuestions.id, position: assessmentQuestions.position }).from(assessmentQuestions)
      .where(eq(assessmentQuestions.assessmentId, assessmentId)).orderBy(asc(assessmentQuestions.position));
    await swap(rows, questionId, direction, (id, position) => tx.update(assessmentQuestions).set({ position }).where(eq(assessmentQuestions.id, id)));
  });
}

const extra = sql`coalesce(max(${attemptAllowances.extra}), 0)`;

/** Learners who used every attempt without passing, in any version of a course. Callers check ownership first. */
export async function listStuckLearners(db: Pick<Database, "select">, courseId: string) {
  return db.select({
    assessmentId: assessments.id, enrollmentId: enrollments.id, userId: users.id, learner: users.name,
    lessonTitle: lessons.title, attempts: count(), bestCorrect: max(assessmentAttempts.correctCount), questionCount: max(assessmentAttempts.questionCount),
  }).from(assessmentAttempts)
    .innerJoin(assessments, eq(assessments.id, assessmentAttempts.assessmentId))
    .innerJoin(courseVersions, eq(courseVersions.id, assessments.versionId))
    .innerJoin(enrollments, eq(enrollments.id, assessmentAttempts.enrollmentId))
    .innerJoin(users, eq(users.id, enrollments.userId))
    .leftJoin(lessons, eq(lessons.id, assessments.lessonId))
    .leftJoin(attemptAllowances, and(eq(attemptAllowances.assessmentId, assessments.id), eq(attemptAllowances.enrollmentId, enrollments.id)))
    .where(and(eq(courseVersions.courseId, courseId), eq(enrollments.status, "active"), isNotNull(assessments.maxAttempts)))
    .groupBy(assessments.id, enrollments.id, users.id, lessons.id)
    .having(and(
      sql`not coalesce(bool_or(${assessmentAttempts.passed}), false)`,
      gte(count(), sql`${assessments.maxAttempts} + ${extra}`),
      sql`bool_and(${or(isNotNull(assessmentAttempts.submittedAt), lt(assessmentAttempts.deadline, sql`now()`))})`,
    ))
    .orderBy(asc(users.name), asc(enrollments.id)).limit(100);
}

/** Gives a learner who ran out one more attempt. Repeating it has no effect until they use it. */
export async function allowAttempt(userId: string, courseId: string, assessmentId: string, enrollmentId: string) {
  await database().transaction(async (tx) => {
    await lockOwned(tx, userId, courseId);
    const stuck = (await listStuckLearners(tx, courseId)).find((row) => row.assessmentId === assessmentId && row.enrollmentId === enrollmentId);
    if (!stuck) return refuse("That learner still has an attempt left, or has already passed.");
    await tx.insert(attemptAllowances).values({ assessmentId, enrollmentId, extra: 1 })
      .onConflictDoUpdate({ target: [attemptAllowances.enrollmentId, attemptAllowances.assessmentId], set: { extra: sql`${attemptAllowances.extra} + 1` } });
    await recordAudit(tx, { actorId: userId, action: "learner.attempt_allowed", targetType: "person", targetId: stuck.userId });
  });
}
