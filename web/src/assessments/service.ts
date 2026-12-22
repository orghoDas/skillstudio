import "server-only";

import { and, asc, desc, eq } from "drizzle-orm";
import { database, type Database } from "@/db/client";
import {
  assessmentAttempts, assessmentQuestions, assessments, attemptAllowances, courses, courseVersions, enrollments, lessons,
} from "@/db/schema";
import { isId } from "@/forms/fields";
import { unlockedLessons } from "@/learning/progression";
import { completedLessons, openEnrollment, readableCourse, recordProgress, versionLessons } from "@/learning/service";
import { answersReleased, grade, validAnswers } from "./grading";

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
type Attempt = typeof assessmentAttempts.$inferSelect;

// Answers sent just before the deadline may arrive just after it.
const graceMs = 5_000;
const isOver = (attempt: Attempt) => attempt.deadline !== null && Date.now() > attempt.deadline.getTime() + graceMs;

const questionsOf = (tx: Transaction, assessmentId: string) => tx.select().from(assessmentQuestions)
  .where(eq(assessmentQuestions.assessmentId, assessmentId)).orderBy(asc(assessmentQuestions.position));

/**
 * The learner's enrollment and its attempts at one assessment, or null without access.
 * Locks the enrollment, so starting, saving, submitting and completing take turns.
 * An attempt that ran out of time is graded here with the answers saved by then.
 */
async function lockAssessment(tx: Transaction, userId: string, assessmentId: string) {
  if (!isId(assessmentId)) return null;
  const [row] = await tx.select({
    assessment: assessments, enrollment: { id: enrollments.id, versionId: enrollments.versionId },
    slug: courses.slug, courseTitle: courseVersions.title, lessonTitle: lessons.title,
  }).from(assessments)
    .innerJoin(enrollments, and(eq(enrollments.versionId, assessments.versionId), eq(enrollments.userId, userId), openEnrollment))
    .innerJoin(courses, and(eq(courses.id, enrollments.courseId), readableCourse))
    .innerJoin(courseVersions, eq(courseVersions.id, assessments.versionId))
    .leftJoin(lessons, eq(lessons.id, assessments.lessonId))
    .where(eq(assessments.id, assessmentId)).for("update", { of: enrollments });
  if (!row) return null;

  const { assessment, enrollment } = row;
  const steps = await versionLessons(tx, enrollment.versionId);
  const completed = await completedLessons(tx, enrollment.id);
  const unlocked = assessment.lessonId
    ? unlockedLessons(steps, completed).has(assessment.lessonId)
    : steps.every((step) => completed.has(step.id));

  const mine = and(eq(assessmentAttempts.assessmentId, assessmentId), eq(assessmentAttempts.enrollmentId, enrollment.id));
  const attempts = await tx.select().from(assessmentAttempts).where(mine).orderBy(desc(assessmentAttempts.number));
  if (attempts[0] && !attempts[0].submittedAt && isOver(attempts[0])) {
    attempts[0] = await submit(tx, row, attempts[0], attempts[0].answers, attempts[0].deadline!);
  }
  const [allowance] = await tx.select({ extra: attemptAllowances.extra }).from(attemptAllowances)
    .where(and(eq(attemptAllowances.assessmentId, assessmentId), eq(attemptAllowances.enrollmentId, enrollment.id)));
  const attemptsLeft = assessment.maxAttempts === null ? null
    : Math.max(0, assessment.maxAttempts + (allowance?.extra ?? 0) - attempts.length);
  return { ...row, unlocked, attempts, attemptsLeft, passed: attempts.some((attempt) => attempt.passed) };
}

/** Grades an attempt. Passing a quiz completes its lesson, and passing the exam can finish the course. */
async function submit(
  tx: Transaction, { assessment, enrollment }: { assessment: typeof assessments.$inferSelect; enrollment: { id: string; versionId: string } },
  attempt: Attempt, input: unknown, submittedAt: Date,
) {
  const questions = await questionsOf(tx, assessment.id);
  const answers = validAnswers(questions, input);
  const [graded] = await tx.update(assessmentAttempts)
    .set({ answers, submittedAt, ...grade(questions, answers, assessment.passingPercent) })
    .where(eq(assessmentAttempts.id, attempt.id)).returning();
  if (graded.passed) await recordProgress(tx, enrollment, assessment.lessonId ?? undefined);
  return graded;
}

/** Everything the quiz or exam page shows. Questions are included only during an attempt, and never with their answers. */
export async function readAssessment(userId: string, assessmentId: string) {
  return database().transaction(async (tx) => {
    const found = await lockAssessment(tx, userId, assessmentId);
    if (!found) return null;
    const { assessment, attempts, attemptsLeft, passed, unlocked, slug, courseTitle, lessonTitle } = found;
    const questions = await questionsOf(tx, assessmentId);
    const open = attempts.find((attempt) => !attempt.submittedAt);
    return {
      slug, courseTitle, lessonTitle, lessonId: assessment.lessonId, unlocked, passed, attemptsLeft,
      passingPercent: assessment.passingPercent, timeLimitMinutes: assessment.timeLimitMinutes, questionCount: questions.length,
      attempts: attempts.filter((attempt) => attempt.submittedAt)
        .map(({ id, number, submittedAt, correctCount, questionCount, passed }) => ({ id, number, submittedAt: submittedAt!, correctCount, questionCount, passed })),
      open: open ? {
        id: open.id, answers: open.answers,
        remainingMs: open.deadline && Math.max(0, open.deadline.getTime() - Date.now()),
        questions: questions.map(({ id, prompt, options }) => ({ id, prompt, options })),
      } : null,
    };
  });
}

/** Starts an attempt, or keeps the open one. Safe to repeat. */
export async function startAttempt(userId: string, assessmentId: string) {
  return database().transaction(async (tx) => {
    const found = await lockAssessment(tx, userId, assessmentId);
    if (!found?.unlocked || found.passed) return false;
    const { assessment, enrollment, attempts, attemptsLeft } = found;
    if (attempts[0] && !attempts[0].submittedAt) return true;
    if (attemptsLeft === 0) return false;
    const startedAt = new Date();
    const limit = assessment.timeLimitMinutes;
    await tx.insert(assessmentAttempts).values({
      assessmentId, enrollmentId: enrollment.id, number: attempts.length + 1, startedAt,
      deadline: limit === null ? null : new Date(startedAt.getTime() + limit * 60_000),
    });
    return true;
  });
}

async function lockOpenAttempt(tx: Transaction, userId: string, attemptId: string) {
  if (!isId(attemptId)) return null;
  const [found] = await tx.select({ assessmentId: assessmentAttempts.assessmentId }).from(assessmentAttempts).where(eq(assessmentAttempts.id, attemptId));
  const state = found && await lockAssessment(tx, userId, found.assessmentId);
  const attempt = state?.attempts.find((item) => item.id === attemptId);
  return state && attempt ? { state, attempt } : null;
}

/** Saves all answers so far. Returns false once the attempt is over. */
export async function saveAnswers(userId: string, attemptId: string, input: unknown) {
  return database().transaction(async (tx) => {
    const found = await lockOpenAttempt(tx, userId, attemptId);
    if (!found || found.attempt.submittedAt) return false;
    const answers = validAnswers(await questionsOf(tx, found.attempt.assessmentId), input);
    await tx.update(assessmentAttempts).set({ answers }).where(eq(assessmentAttempts.id, attemptId));
    return true;
  });
}

/** Submits an attempt once. Late or repeated submissions keep the grade already recorded. */
export async function submitAttempt(userId: string, attemptId: string, input: unknown) {
  return database().transaction(async (tx) => {
    const found = await lockOpenAttempt(tx, userId, attemptId);
    if (!found) return false;
    if (!found.attempt.submittedAt) await submit(tx, found.state, found.attempt, input, new Date());
    return true;
  });
}

/** One graded attempt. Correct answers are left out until the assessment's rule releases them. */
export async function readResult(userId: string, attemptId: string) {
  return database().transaction(async (tx) => {
    const found = await lockOpenAttempt(tx, userId, attemptId);
    if (!found) return null;
    const { state: { assessment, passed, attemptsLeft, attempts, slug, courseTitle, lessonTitle }, attempt } = found;
    if (!attempt.submittedAt) return { assessmentId: assessment.id, open: true } as const;
    // An attempt in progress hides the answers again.
    const released = attempts.every((item) => item.submittedAt) && answersReleased(assessment.answerRelease, passed, attemptsLeft);
    return {
      open: false, assessmentId: assessment.id, slug, courseTitle, lessonTitle, lessonId: assessment.lessonId, assessmentPassed: passed, attemptsLeft,
      number: attempt.number, passed: attempt.passed!, correctCount: attempt.correctCount!, questionCount: attempt.questionCount!,
      passingPercent: assessment.passingPercent, timedOut: attempt.deadline?.getTime() === attempt.submittedAt.getTime(), release: assessment.answerRelease,
      review: released ? (await questionsOf(tx, assessment.id)).map(({ id, prompt, options, correctOption, explanation }) =>
        ({ id, prompt, options, correctOption, explanation, answer: attempt.answers[id] ?? null })) : null,
    } as const;
  });
}
