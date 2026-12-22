import "server-only";

import { and, asc, count, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { database } from "@/db/client";
import { categories, courses, courseVersions } from "@/db/schema";
import type { CatalogFilters } from "./filters";
import { loadStructures } from "./structure";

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
    const rows = await tx.select({ ...publicFields, versionId: courseVersions.id })
      .from(courses).innerJoin(courseVersions, publishedVersion).innerJoin(categories, eq(categories.id, courses.categoryId))
      .where(where).orderBy(order, asc(courses.slug)).limit(pageSize).offset((page - 1) * pageSize);
    const structures = await loadStructures(tx, rows.map((row) => row.versionId));
    const items = rows.map(({ versionId, ...row }) => ({ ...row, structure: structures.get(versionId)! }));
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

    const { versionId, ...details } = course;
    return { ...details, structure: (await loadStructures(tx, [versionId])).get(versionId)! };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}

const treeLimit = 40;

/** The newest published courses by topic, for the file tree beside every page. */
export async function courseTree() {
  const rows = await database().select({ slug: courses.slug, title: courseVersions.title, artwork: courseVersions.artwork, topic: categories.name, total: sql<number>`count(*) over ()`.mapWith(Number) })
    .from(courses).innerJoin(courseVersions, publishedVersion).innerJoin(categories, eq(categories.id, courses.categoryId))
    .where(publicCourse).orderBy(desc(courses.publishedAt), asc(courses.slug)).limit(treeLimit);
  const topics = Map.groupBy(rows, (row) => row.topic);
  return {
    total: rows[0]?.total ?? 0,
    topics: [...topics].sort(([a], [b]) => a.localeCompare(b)).map(([name, items]) => ({
      name, courses: items.map(({ slug, title, artwork }) => ({ slug, title, artwork })),
    })),
  };
}

/** Every published course, for search engines. A sitemap holds at most 50,000 addresses. */
export const publishedCourses = () => database().select({ slug: courses.slug, publishedAt: courses.publishedAt })
  .from(courses).where(publicCourse).orderBy(desc(courses.publishedAt)).limit(49_000);

export type CourseTree = Awaited<ReturnType<typeof courseTree>>;
export type PublicCourseCard = Awaited<ReturnType<typeof listCatalog>>["items"][number];
