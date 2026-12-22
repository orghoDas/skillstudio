import { randomUUID } from "node:crypto";
import { loadEnvConfig } from "@next/env";
import { eq } from "drizzle-orm";
import { database } from "@/db/client";
import { categories, courseModules, courses, courseVersions, lessons, users } from "@/db/schema";

loadEnvConfig(process.cwd());
process.env.BETTER_AUTH_SECRET ||= "local-server-tests-only-not-a-real-secret";

export async function makeUser(values: Partial<typeof users.$inferInsert> = {}) {
  const [user] = await database().insert(users)
    .values({ name: "Test learner", email: `${randomUUID()}@example.test`, emailVerified: true, ...values }).returning();
  return user;
}

export async function addVersion(courseId: string, number: number, lessonCount: number) {
  const db = database();
  const [version] = await db.insert(courseVersions).values({
    courseId, number, title: `Version ${number}`, summary: "Test", description: "Test", level: "beginner", artwork: "data", durationMinutes: 10, state: "published",
  }).returning();
  const [module] = await db.insert(courseModules).values({ versionId: version.id, title: "Module", position: 1 }).returning();
  const rows = await db.insert(lessons).values(Array.from({ length: lessonCount }, (_, index) => ({
    moduleId: module.id, title: `Lesson ${index + 1}`, position: index + 1, durationMinutes: 5, body: "Body", isPreview: index === 0,
  }))).returning();
  return { version, lessons: rows.sort((a, b) => a.position - b.position).map((lesson) => lesson.id) };
}

/** A throwaway published course. It is archived afterwards so catalog tests don't see it. */
export async function makeCourse(lessonCount = 3) {
  const db = database();
  const slug = `test-${randomUUID()}`;
  const [category] = await db.insert(categories).values({ slug, name: "Test" }).returning();
  const [course] = await db.insert(courses).values({ slug, categoryId: category.id }).returning();
  const first = await addVersion(course.id, 1, lessonCount);
  await publish(course.id, first.version.id);
  return { id: course.id, slug, versionId: first.version.id, lessons: first.lessons };
}

export async function publish(courseId: string, versionId: string) {
  await database().update(courses).set({ status: "published", publishedVersionId: versionId, publishedAt: new Date(0) }).where(eq(courses.id, courseId));
}

export async function archive(courseId: string) {
  await database().update(courses).set({ status: "archived" }).where(eq(courses.id, courseId));
}
