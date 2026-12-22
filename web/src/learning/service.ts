import "server-only";

import { and, asc, count, desc, eq, inArray, max, ne, sql } from "drizzle-orm";
import { database, type Database } from "@/db/client";
import {
  courseModules, courses, courseVersions, enrollments, lessonBookmarks, lessonCompletions, lessonNotes, lessons, wishlistItems,
} from "@/db/schema";
import { assessmentStates } from "@/assessments/state";
import { loadStructures } from "@/catalog/structure";
import { isId } from "@/forms/fields";
import { resumeLesson, unlockedLessons } from "./progression";

type Reader = Pick<Database, "select">;

export const openEnrollment = ne(enrollments.status, "canceled");
// Archived courses stay open to the people already enrolled in them.
export const readableCourse = inArray(courses.status, ["published", "archived"]);

export function versionLessons(db: Reader, versionId: string) {
  return db.select({
    id: lessons.id,
    title: lessons.title,
    kind: lessons.kind,
    isPreview: lessons.isPreview,
    durationMinutes: lessons.durationMinutes,
    moduleId: courseModules.id,
    moduleTitle: courseModules.title,
  }).from(lessons).innerJoin(courseModules, eq(courseModules.id, lessons.moduleId))
    .where(eq(courseModules.versionId, versionId))
    .orderBy(asc(courseModules.position), asc(lessons.position));
}

export async function completedLessons(db: Reader, enrollmentId: string) {
  const rows = await db.select({ id: lessonCompletions.lessonId }).from(lessonCompletions)
    .where(eq(lessonCompletions.enrollmentId, enrollmentId));
  return new Set(rows.map((row) => row.id));
}

/** The learner's open enrollment whose version contains this lesson. Every write starts here. */
async function enrollmentForLesson(db: Reader, userId: string, lessonId: string) {
  const [row] = await db.select({ id: enrollments.id, versionId: enrollments.versionId, status: enrollments.status, slug: courses.slug })
    .from(lessons)
    .innerJoin(courseModules, eq(courseModules.id, lessons.moduleId))
    .innerJoin(enrollments, and(eq(enrollments.versionId, courseModules.versionId), eq(enrollments.userId, userId), openEnrollment))
    .innerJoin(courses, and(eq(courses.id, enrollments.courseId), readableCourse))
    .where(eq(lessons.id, lessonId));
  return row;
}

async function openLesson(db: Reader, userId: string, lessonId: string) {
  const enrollment = await enrollmentForLesson(db, userId, lessonId);
  if (!enrollment) return null;
  const steps = await versionLessons(db, enrollment.versionId);
  const completed = await completedLessons(db, enrollment.id);
  return unlockedLessons(steps, completed).has(lessonId) ? { enrollment } : null;
}

/** Enrolls in a published course at its current version. Safe to repeat. */
export async function enroll(userId: string, slug: string) {
  return database().transaction(async (tx) => {
    const [course] = await tx.select({ id: courses.id, versionId: courses.publishedVersionId }).from(courses)
      .where(and(eq(courses.slug, slug), eq(courses.status, "published"))).for("share");
    if (!course?.versionId) return false;
    await tx.insert(enrollments).values({ userId, courseId: course.id, versionId: course.versionId })
      .onConflictDoUpdate({
        target: [enrollments.userId, enrollments.courseId],
        set: { status: sql`case when ${enrollments.completedAt} is null then 'active' else 'completed' end::enrollment_status` },
        setWhere: eq(enrollments.status, "canceled"),
      });
    await tx.delete(wishlistItems).where(and(eq(wishlistItems.userId, userId), eq(wishlistItems.courseId, course.id)));
    return true;
  });
}

/**
 * Records a finished lesson, and finishes the course once every lesson and the
 * final exam are done. Callers hold the enrollment lock.
 */
export async function recordProgress(tx: Pick<Database, "select" | "insert" | "update">, enrollment: { id: string; versionId: string }, lessonId?: string) {
  if (lessonId) await tx.insert(lessonCompletions).values({ enrollmentId: enrollment.id, lessonId }).onConflictDoNothing();
  const steps = await versionLessons(tx, enrollment.versionId);
  const completed = await completedLessons(tx, enrollment.id);
  const { exam } = await assessmentStates(tx, enrollment.versionId, enrollment.id);
  const lessonsDone = steps.every((step) => completed.has(step.id));
  const finished = lessonsDone && (!exam || exam.passed);
  if (finished) {
    await tx.update(enrollments).set({ status: "completed", completedAt: new Date() })
      .where(and(eq(enrollments.id, enrollment.id), eq(enrollments.status, "active")));
  }
  const next = lessonsDone ? undefined : resumeLesson(steps, completed);
  return { finished, nextLessonId: next?.id, examId: lessonsDone && !finished ? exam?.id : undefined };
}

/** Marks an unlocked lesson complete. A lesson with a quiz is completed by passing the quiz instead. */
export async function completeLesson(userId: string, lessonId: string) {
  return database().transaction(async (tx) => {
    const found = await enrollmentForLesson(tx, userId, lessonId);
    if (!found) return null;
    // Two tabs finishing different lessons take turns, so the last one sees both.
    await tx.select({ id: enrollments.id }).from(enrollments).where(eq(enrollments.id, found.id)).for("update");
    const open = await openLesson(tx, userId, lessonId);
    if (!open) return null;

    const { enrollment } = open;
    const { quizzes } = await assessmentStates(tx, enrollment.versionId, enrollment.id);
    if (quizzes.get(lessonId)?.passed === false) return null;
    return { slug: enrollment.slug, ...await recordProgress(tx, enrollment, lessonId) };
  });
}

export async function saveNote(userId: string, lessonId: string, body: string) {
  const db = database();
  const open = await openLesson(db, userId, lessonId);
  if (!open) return false;
  const key = { enrollmentId: open.enrollment.id, lessonId };
  if (body) {
    await db.insert(lessonNotes).values({ ...key, body })
      .onConflictDoUpdate({ target: [lessonNotes.enrollmentId, lessonNotes.lessonId], set: { body, updatedAt: new Date() } });
  } else {
    await db.delete(lessonNotes).where(and(eq(lessonNotes.enrollmentId, key.enrollmentId), eq(lessonNotes.lessonId, lessonId)));
  }
  return true;
}

export async function setBookmark(userId: string, lessonId: string, saved: boolean) {
  const db = database();
  const open = await openLesson(db, userId, lessonId);
  if (!open) return false;
  const enrollmentId = open.enrollment.id;
  if (saved) await db.insert(lessonBookmarks).values({ enrollmentId, lessonId }).onConflictDoNothing();
  else await db.delete(lessonBookmarks).where(and(eq(lessonBookmarks.enrollmentId, enrollmentId), eq(lessonBookmarks.lessonId, lessonId)));
  return true;
}

export async function setWishlist(userId: string, slug: string, saved: boolean) {
  const db = database();
  const [course] = await db.select({ id: courses.id }).from(courses).where(and(eq(courses.slug, slug), eq(courses.status, "published")));
  if (!course) return false;
  if (saved) await db.insert(wishlistItems).values({ userId, courseId: course.id }).onConflictDoNothing();
  else await db.delete(wishlistItems).where(and(eq(wishlistItems.userId, userId), eq(wishlistItems.courseId, course.id)));
  return true;
}

/** How a course relates to one learner, for the course page. */
export async function courseState(userId: string, slug: string) {
  const db = database();
  const [enrollment] = await db.select({ status: enrollments.status }).from(enrollments)
    .innerJoin(courses, eq(courses.id, enrollments.courseId))
    .where(and(eq(enrollments.userId, userId), eq(courses.slug, slug), openEnrollment));
  const [wish] = await db.select({ slug: courses.slug }).from(wishlistItems)
    .innerJoin(courses, eq(courses.id, wishlistItems.courseId))
    .where(and(eq(wishlistItems.userId, userId), eq(courses.slug, slug)));
  return { enrollment: enrollment?.status ?? null, wishlisted: Boolean(wish) };
}

/** Where "Continue" leads for an enrolled learner. */
export async function resumePath(userId: string, slug: string) {
  const db = database();
  const [enrollment] = await db.select({ id: enrollments.id, versionId: enrollments.versionId }).from(enrollments)
    .innerJoin(courses, eq(courses.id, enrollments.courseId))
    .where(and(eq(enrollments.userId, userId), eq(courses.slug, slug), openEnrollment, readableCourse));
  if (!enrollment) return null;
  const steps = await versionLessons(db, enrollment.versionId);
  const completed = await completedLessons(db, enrollment.id);
  if (steps.every((step) => completed.has(step.id))) {
    const { exam } = await assessmentStates(db, enrollment.versionId, enrollment.id);
    if (exam && !exam.passed) return `/assessments/${exam.id}`;
  }
  const lesson = resumeLesson(steps, completed);
  return lesson ? `/courses/${slug}/lessons/${lesson.id}` : null;
}

/**
 * Decides whether someone may read a lesson, and returns its content only then.
 * Enrolled learners read their own version in order. Everyone else can read
 * preview lessons of the published version.
 */
export async function readLesson(userId: string | null, slug: string, lessonId: string) {
  if (!isId(lessonId)) return { access: "missing" } as const;
  const db = database();
  const [lesson] = await db.select({
    id: lessons.id,
    title: lessons.title,
    kind: lessons.kind,
    isPreview: lessons.isPreview,
    durationMinutes: lessons.durationMinutes,
    versionId: courseVersions.id,
    courseTitle: courseVersions.title,
    courseStatus: courses.status,
    publishedVersionId: courses.publishedVersionId,
  }).from(lessons)
    .innerJoin(courseModules, eq(courseModules.id, lessons.moduleId))
    .innerJoin(courseVersions, eq(courseVersions.id, courseModules.versionId))
    .innerJoin(courses, eq(courses.id, courseVersions.courseId))
    .where(and(eq(lessons.id, lessonId), eq(courses.slug, slug), readableCourse));
  if (!lesson) return { access: "missing" } as const;

  const published = lesson.courseStatus === "published" && lesson.versionId === lesson.publishedVersionId;
  const enrollment = userId ? await enrollmentForLesson(db, userId, lessonId) : undefined;
  if (!enrollment && !published) return { access: "missing" } as const;
  if (!enrollment && !lesson.isPreview) return { access: "enroll" } as const;

  const steps = await versionLessons(db, lesson.versionId);
  const completed = enrollment ? await completedLessons(db, enrollment.id) : new Set<string>();
  const unlocked = enrollment
    ? unlockedLessons(steps, completed)
    : new Set(steps.filter((step) => step.isPreview).map((step) => step.id));
  if (!unlocked.has(lessonId)) return { access: "locked" } as const;

  const [content] = await db.select({ body: lessons.body, videoUrl: lessons.videoUrl }).from(lessons).where(eq(lessons.id, lessonId));
  const saved = enrollment && and(eq(lessonNotes.enrollmentId, enrollment.id), eq(lessonNotes.lessonId, lessonId));
  const [note] = saved ? await db.select({ body: lessonNotes.body }).from(lessonNotes).where(saved) : [];
  const [bookmark] = enrollment
    ? await db.select({ id: lessonBookmarks.lessonId }).from(lessonBookmarks)
      .where(and(eq(lessonBookmarks.enrollmentId, enrollment.id), eq(lessonBookmarks.lessonId, lessonId)))
    : [];
  // Guests don't see quizzes on preview lessons.
  const { quizzes, exam } = enrollment
    ? await assessmentStates(db, enrollment.versionId, enrollment.id)
    : { quizzes: new Map(), exam: null };

  return {
    access: enrollment ? "enrolled" : "preview",
    lesson: { id: lesson.id, title: lesson.title, kind: lesson.kind, durationMinutes: lesson.durationMinutes, ...content },
    courseTitle: lesson.courseTitle,
    outline: steps.map((step) => ({ ...step, completed: completed.has(step.id), unlocked: unlocked.has(step.id), hasQuiz: quizzes.has(step.id) })),
    quiz: quizzes.get(lessonId) ?? null,
    exam: exam && { ...exam, unlocked: steps.every((step) => completed.has(step.id)) },
    note: note?.body ?? "",
    bookmarked: Boolean(bookmark),
  } as const;
}

/** Every open enrollment with its progress, most recently studied first. */
export async function listLearning(userId: string) {
  const db = database();
  const totals = db.select({ versionId: courseModules.versionId, total: count(lessons.id).as("total") })
    .from(courseModules).innerJoin(lessons, eq(lessons.moduleId, courseModules.id)).groupBy(courseModules.versionId).as("totals");
  const done = db.select({
    enrollmentId: lessonCompletions.enrollmentId,
    done: count().as("done"),
    last: max(lessonCompletions.completedAt).as("last"),
  }).from(lessonCompletions).groupBy(lessonCompletions.enrollmentId).as("done_lessons");
  return db.select({
    enrollmentId: enrollments.id,
    versionId: enrollments.versionId,
    slug: courses.slug,
    title: courseVersions.title,
    status: enrollments.status,
    total: sql<number>`coalesce(${totals.total}, 0)`.mapWith(Number),
    completed: sql<number>`coalesce(${done.done}, 0)`.mapWith(Number),
  }).from(enrollments)
    .innerJoin(courses, and(eq(courses.id, enrollments.courseId), readableCourse))
    .innerJoin(courseVersions, eq(courseVersions.id, enrollments.versionId))
    .leftJoin(totals, eq(totals.versionId, enrollments.versionId))
    .leftJoin(done, eq(done.enrollmentId, enrollments.id))
    .where(and(eq(enrollments.userId, userId), openEnrollment))
    .orderBy(desc(sql`coalesce(${done.last}, ${enrollments.enrolledAt})`));
}

type Learning = Awaited<ReturnType<typeof listLearning>>[number];

/** The shape of one enrolled course, which lessons are done, and what comes next. */
export async function courseProgress({ versionId, enrollmentId }: Pick<Learning, "versionId" | "enrollmentId">) {
  const db = database();
  const structure = (await loadStructures(db, [versionId])).get(versionId)!;
  const done = await completedLessons(db, enrollmentId);
  const { exam } = await assessmentStates(db, versionId, enrollmentId);
  const steps = structure.modules.flatMap((module) => module.lessons);
  const lessonsDone = steps.every((step) => done.has(step.id));
  return { structure, done, examPassed: exam?.passed ?? false, next: lessonsDone ? null : resumeLesson(steps, done) ?? null };
}

export async function listSaved(userId: string) {
  const db = database();
  const place = { lessonId: lessons.id, lessonTitle: lessons.title, slug: courses.slug, courseTitle: courseVersions.title };
  const mine = and(eq(enrollments.userId, userId), openEnrollment);
  const bookmarks = await db.select(place).from(lessonBookmarks)
    .innerJoin(enrollments, eq(enrollments.id, lessonBookmarks.enrollmentId))
    .innerJoin(lessons, eq(lessons.id, lessonBookmarks.lessonId))
    .innerJoin(courses, and(eq(courses.id, enrollments.courseId), readableCourse))
    .innerJoin(courseVersions, eq(courseVersions.id, enrollments.versionId))
    .where(mine).orderBy(desc(lessonBookmarks.createdAt));
  const notes = await db.select({ ...place, body: lessonNotes.body }).from(lessonNotes)
    .innerJoin(enrollments, eq(enrollments.id, lessonNotes.enrollmentId))
    .innerJoin(lessons, eq(lessons.id, lessonNotes.lessonId))
    .innerJoin(courses, and(eq(courses.id, enrollments.courseId), readableCourse))
    .innerJoin(courseVersions, eq(courseVersions.id, enrollments.versionId))
    .where(mine).orderBy(desc(lessonNotes.updatedAt));
  const wishlist = await db.select({ slug: courses.slug, title: courseVersions.title, summary: courseVersions.summary })
    .from(wishlistItems)
    .innerJoin(courses, and(eq(courses.id, wishlistItems.courseId), eq(courses.status, "published")))
    .innerJoin(courseVersions, eq(courseVersions.id, courses.publishedVersionId))
    .where(eq(wishlistItems.userId, userId)).orderBy(desc(wishlistItems.createdAt));
  return { bookmarks, notes, wishlist };
}
