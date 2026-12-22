import "server-only";

import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { Database } from "@/db/client";
import { assessmentAttempts, assessmentQuestions, assessments } from "@/db/schema";

type Reader = Pick<Database, "select">;

/** A learner's quizzes by lesson, and the final exam, with whether each is passed. */
export async function assessmentStates(db: Reader, versionId: string, enrollmentId: string) {
  const passed = db.select({ one: sql`1` }).from(assessmentAttempts)
    .where(and(eq(assessmentAttempts.assessmentId, assessments.id), eq(assessmentAttempts.enrollmentId, enrollmentId), assessmentAttempts.passed));
  const rows = await db.select({ id: assessments.id, lessonId: assessments.lessonId, passed: sql<boolean>`exists (${passed})` })
    .from(assessments).where(eq(assessments.versionId, versionId));
  return {
    quizzes: new Map(rows.flatMap(({ lessonId, ...row }) => lessonId ? [[lessonId, row] as const] : [])),
    exam: rows.find((row) => !row.lessonId) ?? null,
  };
}

/** Every quiz and exam in a version with its questions and correct answers, for authors and reviewers only. */
export async function questionSets(db: Reader, versionId: string) {
  const sets = await db.select().from(assessments).where(eq(assessments.versionId, versionId));
  const questions = sets.length ? await db.select().from(assessmentQuestions)
    .where(inArray(assessmentQuestions.assessmentId, sets.map((set) => set.id))).orderBy(asc(assessmentQuestions.position)) : [];
  return sets.map((set) => ({ ...set, questions: questions.filter((question) => question.assessmentId === set.id) }));
}
