import "server-only";

import { and, asc, count, desc, eq, isNull, ne, sql } from "drizzle-orm";
import { database } from "@/db/client";
import {
  assessmentAttempts, assessmentQuestions, assessments, certificates, courseModules, courseVersions, enrollments, lessonCompletions, lessons, users,
} from "@/db/schema";

// Reports for a course's owner. Callers check ownership first. Learners appear
// by name only: instructors don't get email addresses.

const joined = ne(enrollments.status, "canceled");
const rosterPage = 25;

/** Numbers for one version, since each version has its own lessons and questions. */
export async function versionReport(courseId: string, wanted?: number) {
  const db = database();
  return db.transaction(async (tx) => {
    const versions = await tx.select({
      id: courseVersions.id, number: courseVersions.number, learners: count(enrollments.id),
      finished: count(sql`case when ${enrollments.status} = 'completed' then 1 end`), certificates: count(certificates.id),
      recent: sql<number>`count(*) filter (where exists (select 1 from ${lessonCompletions} where ${lessonCompletions.enrollmentId} = ${enrollments.id} and ${lessonCompletions.completedAt} > now() - interval '30 days'))`.mapWith(Number),
    }).from(courseVersions)
      .leftJoin(enrollments, and(eq(enrollments.versionId, courseVersions.id), joined))
      .leftJoin(certificates, and(eq(certificates.enrollmentId, enrollments.id), isNull(certificates.revokedAt)))
      .where(and(eq(courseVersions.courseId, courseId), eq(courseVersions.state, "published")))
      .groupBy(courseVersions.id).orderBy(desc(courseVersions.number));
    const version = versions.find((item) => item.number === wanted) ?? versions[0];
    if (!version) return null;

    const lessonRows = await tx.select({ id: lessons.id, title: lessons.title, done: count(enrollments.id) }).from(lessons)
      .innerJoin(courseModules, eq(courseModules.id, lessons.moduleId))
      .leftJoin(lessonCompletions, eq(lessonCompletions.lessonId, lessons.id))
      .leftJoin(enrollments, and(eq(enrollments.id, lessonCompletions.enrollmentId), joined))
      .where(eq(courseModules.versionId, version.id))
      .groupBy(lessons.id, courseModules.position).orderBy(asc(courseModules.position), asc(lessons.position));

    const submitted = and(eq(assessmentAttempts.assessmentId, assessments.id), sql`${assessmentAttempts.submittedAt} is not null`);
    const checks = await tx.select({
      id: assessments.id, lessonId: assessments.lessonId, lessonTitle: lessons.title, attempts: count(assessmentAttempts.id),
      learners: sql<number>`count(distinct ${assessmentAttempts.enrollmentId})`.mapWith(Number),
      passed: sql<number>`count(distinct ${assessmentAttempts.enrollmentId}) filter (where ${assessmentAttempts.passed})`.mapWith(Number),
      average: sql<number | null>`round(avg(${assessmentAttempts.correctCount} * 100.0 / nullif(${assessmentAttempts.questionCount}, 0)))::int`,
    }).from(assessments).leftJoin(lessons, eq(lessons.id, assessments.lessonId)).leftJoin(assessmentAttempts, submitted)
      .where(eq(assessments.versionId, version.id)).groupBy(assessments.id, lessons.id);
    const questions = await tx.select({
      id: assessmentQuestions.id, assessmentId: assessments.id, position: assessmentQuestions.position, prompt: assessmentQuestions.prompt, attempts: count(assessmentAttempts.id),
      correct: sql<number>`count(*) filter (where (${assessmentAttempts.answers} ->> ${assessmentQuestions.id}::text)::int = ${assessmentQuestions.correctOption})`.mapWith(Number),
    }).from(assessmentQuestions).innerJoin(assessments, eq(assessments.id, assessmentQuestions.assessmentId)).leftJoin(assessmentAttempts, submitted)
      .where(eq(assessments.versionId, version.id)).groupBy(assessmentQuestions.id, assessments.id).orderBy(asc(assessmentQuestions.position));
    // Quizzes in lesson order, then the exam.
    const order = (lessonId: string | null) => lessonId ? lessonRows.findIndex((lesson) => lesson.id === lessonId) : lessonRows.length;
    return {
      version, versions: versions.map(({ number, learners }) => ({ number, learners })), lessons: lessonRows,
      assessments: checks.sort((a, b) => order(a.lessonId) - order(b.lessonId))
        .map((check) => ({ ...check, questions: questions.filter((question) => question.assessmentId === check.id) })),
    };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}

const lessonTotal = sql<number>`(select count(*) from ${lessons} inner join ${courseModules} on ${courseModules.id} = ${lessons.moduleId} where ${courseModules.versionId} = ${enrollments.versionId})`.mapWith(Number);
const lessonsDone = sql<number>`(select count(*) from ${lessonCompletions} where ${lessonCompletions.enrollmentId} = ${enrollments.id})`.mapWith(Number);
const lastLesson = sql<Date | null>`(select max(${lessonCompletions.completedAt}) from ${lessonCompletions} where ${lessonCompletions.enrollmentId} = ${enrollments.id})`.mapWith(lessonCompletions.completedAt);
const examBest = sql<number | null>`(select round(max(${assessmentAttempts.correctCount} * 100.0 / nullif(${assessmentAttempts.questionCount}, 0)))::int from ${assessmentAttempts} inner join ${assessments} on ${assessments.id} = ${assessmentAttempts.assessmentId} where ${assessments.lessonId} is null and ${assessmentAttempts.enrollmentId} = ${enrollments.id})`;

/** Learners across every version, newest first. */
export function listLearners(courseId: string) {
  return database().select({
    id: enrollments.id, name: users.name, version: courseVersions.number, status: enrollments.status, enrolledAt: enrollments.enrolledAt,
    completedAt: enrollments.completedAt, lessonsDone, lessonTotal, lastLesson, examBest,
  }).from(enrollments).innerJoin(users, eq(users.id, enrollments.userId)).innerJoin(courseVersions, eq(courseVersions.id, enrollments.versionId))
    .where(and(eq(enrollments.courseId, courseId), joined)).orderBy(desc(enrollments.enrolledAt), desc(enrollments.id)).$dynamic();
}

export async function learnerPage(courseId: string, page: number) {
  const [{ total }] = await database().select({ total: count() }).from(enrollments).where(and(eq(enrollments.courseId, courseId), joined));
  const pageCount = Math.max(1, Math.ceil(total / rosterPage));
  const current = Math.min(page, pageCount);
  return { items: await listLearners(courseId).limit(rosterPage).offset((current - 1) * rosterPage), total, page: current, pageCount };
}

/** Quotes a value for CSV. Text a spreadsheet would run as a formula gets a leading apostrophe. */
export function csvCell(value: string | number | null) {
  if (typeof value === "number") return String(value);
  const text = value ?? "";
  return `"${(/^[\s]*[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
}

const day = (date: Date | null) => date?.toISOString().slice(0, 10) ?? null;

export async function learnersCsv(courseId: string) {
  const rows = (await listLearners(courseId)).map((row) => [
    row.name, row.version, row.status === "completed" ? "Finished" : "In progress", row.lessonsDone, row.lessonTotal, row.examBest,
    day(row.enrolledAt), day(row.lastLesson), day(row.completedAt),
  ]);
  const header = ["Learner", "Version", "Status", "Lessons done", "Lessons", "Best exam score (%)", "Enrolled", "Last lesson finished", "Course finished"];
  // The byte order mark makes Excel read accents correctly.
  return `\uFEFF${[header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
