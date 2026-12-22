import "server-only";

import { asc, eq, inArray } from "drizzle-orm";
import type { Database } from "@/db/client";
import { assessments, courseModules, lessons } from "@/db/schema";

export type Structure = {
  modules: { id: string; title: string; lessons: { id: string; title: string; minutes: number; isPreview: boolean; quiz: boolean }[] }[];
  /** The lowest score that passes, when every quiz asks for the same one. */
  quizPercent: number | null;
  exam: { passingPercent: number; timeLimitMinutes: number | null; maxAttempts: number | null } | null;
};

/** What each version is made of. The course maps and listings are drawn from this. */
export async function loadStructures(db: Pick<Database, "select">, versionIds: string[]) {
  const structures = new Map<string, Structure>(versionIds.map((id) => [id, { modules: [], quizPercent: null, exam: null }]));
  if (!versionIds.length) return structures;

  const checks = await db.select({
    versionId: assessments.versionId, lessonId: assessments.lessonId, passingPercent: assessments.passingPercent,
    timeLimitMinutes: assessments.timeLimitMinutes, maxAttempts: assessments.maxAttempts,
  }).from(assessments).where(inArray(assessments.versionId, versionIds));
  const withQuiz = new Set(checks.map((check) => check.lessonId));

  const rows = await db.select({
    versionId: courseModules.versionId, moduleId: courseModules.id, moduleTitle: courseModules.title,
    lesson: { id: lessons.id, title: lessons.title, minutes: lessons.durationMinutes, isPreview: lessons.isPreview },
  }).from(courseModules).leftJoin(lessons, eq(lessons.moduleId, courseModules.id))
    .where(inArray(courseModules.versionId, versionIds)).orderBy(asc(courseModules.position), asc(lessons.position));
  for (const { versionId, moduleId, moduleTitle, lesson } of rows) {
    const { modules } = structures.get(versionId)!;
    if (!modules.some((module) => module.id === moduleId)) modules.push({ id: moduleId, title: moduleTitle, lessons: [] });
    if (lesson) modules.find((module) => module.id === moduleId)!.lessons.push({ ...lesson, quiz: withQuiz.has(lesson.id) });
  }

  for (const [versionId, structure] of structures) {
    const mine = checks.filter((check) => check.versionId === versionId);
    const scores = new Set(mine.filter((check) => check.lessonId).map((check) => check.passingPercent));
    structure.quizPercent = scores.size === 1 ? [...scores][0] : null;
    const exam = mine.find((check) => !check.lessonId);
    structure.exam = exam ? { passingPercent: exam.passingPercent, timeLimitMinutes: exam.timeLimitMinutes, maxAttempts: exam.maxAttempts } : null;
  }
  return structures;
}
