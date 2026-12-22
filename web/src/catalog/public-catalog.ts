import "server-only";

import { and, asc, count, desc, eq, ilike, or, type SQL } from "drizzle-orm";
import { database } from "@/db/client";
import { assessments, categories, courseModules, courses, courseVersions, lessons } from "@/db/schema";
import type { CatalogFilters } from "./filters";

const publicCourse = eq(courses.status, "published");
const publishedVersion = eq(courseVersions.id, courses.publishedVersionId);
const pageSize = 6;

const publicFields = {
  slug: courses.slug,
  title: courseVersions.title,
  summary: courseVersions.summary,
  level: courseVersions.level,
  artwork: courseVersions.artwork,
  durationMinutes: courseVersions.durationMinutes,
  categoryName: categories.name,
};

export async function listCatalog(filters: CatalogFilters) {
  const db = database();
  const conditions: (SQL | undefined)[] = [publicCourse];
  if (filters.query) {
    const pattern = `%${filters.query.replace(/[\\%_]/g, "\\$&")}%`;
    conditions.push(or(
      ilike(courseVersions.title, pattern),
      ilike(courseVersions.summary, pattern),
      ilike(categories.name, pattern),
    ));
  }
  if (filters.category) conditions.push(eq(categories.slug, filters.category));
  if (filters.level) conditions.push(eq(courseVersions.level, filters.level));

  const order = {
    "": desc(courses.publishedAt),
    shortest: asc(courseVersions.durationMinutes),
  }[filters.sort];
  const where = and(...conditions);

  return db.transaction(async (tx) => {
    const [{ total }] = await tx.select({ total: count() })
      .from(courses).innerJoin(courseVersions, publishedVersion).innerJoin(categories, eq(categories.id, courses.categoryId)).where(where);
    const pageCount = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(filters.page, pageCount);
    const items = await tx.select(publicFields)
      .from(courses).innerJoin(courseVersions, publishedVersion).innerJoin(categories, eq(categories.id, courses.categoryId))
      .where(where).orderBy(order, asc(courses.slug)).limit(pageSize).offset((page - 1) * pageSize);
    const topics = await tx.selectDistinct({ slug: categories.slug, name: categories.name })
      .from(categories).innerJoin(courses, eq(courses.categoryId, categories.id))
      .where(publicCourse).orderBy(asc(categories.name));
    return { items, topics, total, page, pageCount };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}

export async function getPublicCourse(slug: string) {
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return null;

  const db = database();
  return db.transaction(async (tx) => {
    const [course] = await tx.select({
      ...publicFields,
      versionId: courseVersions.id,
      description: courseVersions.description,
      categorySlug: categories.slug,
    }).from(courses).innerJoin(courseVersions, publishedVersion).innerJoin(categories, eq(categories.id, courses.categoryId))
      .where(and(publicCourse, eq(courses.slug, slug))).limit(1);
    if (!course) return null;

    const rows = await tx.select({
      moduleId: courseModules.id,
      moduleTitle: courseModules.title,
      lessonId: lessons.id,
      lessonTitle: lessons.title,
      durationMinutes: lessons.durationMinutes,
      isPreview: lessons.isPreview,
    }).from(courseModules).leftJoin(lessons, eq(lessons.moduleId, courseModules.id))
      .where(eq(courseModules.versionId, course.versionId)).orderBy(asc(courseModules.position), asc(lessons.position));

    const modules = new Map<string, { id: string; title: string; lessons: { id: string; title: string; durationMinutes: number; isPreview: boolean }[] }>();
    for (const row of rows) {
      const module = modules.get(row.moduleId) ?? { id: row.moduleId, title: row.moduleTitle, lessons: [] };
      if (row.lessonId && row.lessonTitle !== null && row.durationMinutes !== null) {
        module.lessons.push({ id: row.lessonId, title: row.lessonTitle, durationMinutes: row.durationMinutes, isPreview: row.isPreview === true });
      }
      modules.set(row.moduleId, module);
    }

    const checks = await tx.select({ lessonId: assessments.lessonId }).from(assessments).where(eq(assessments.versionId, course.versionId));
    const { versionId, ...details } = course;
    return {
      ...details, modules: [...modules.values()],
      quizCount: checks.filter((check) => check.lessonId).length, hasExam: checks.some((check) => !check.lessonId),
    };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}

export type PublicCourseCard = Awaited<ReturnType<typeof listCatalog>>["items"][number];
