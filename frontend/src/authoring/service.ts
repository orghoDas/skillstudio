import "server-only";

import { randomBytes, randomUUID } from "node:crypto";
import { and, asc, count, desc, eq, inArray, max, ne, sql } from "drizzle-orm";
import { recordAudit } from "@/audit/record";
import { database, type Database } from "@/db/client";
import { assessmentQuestions, assessments, categories, courseModules, courses, courseVersions, enrollments, lessons, users } from "@/db/schema";
import { unprintable } from "@/certificates/fonts";
import { questionSets } from "@/assessments/state";
import { videoEmbedUrl } from "@/learning/video";
import { staffPermissions } from "@/staff/permissions";

export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
type Reader = Pick<Database, "select">;

/** An expected refusal whose message is safe to show. */
export class AuthoringError extends Error {}
export const refuse: (message: string) => never = (message: string): never => { throw new AuthoringError(message); };

export type CourseDetails = Pick<typeof courseVersions.$inferInsert, "title" | "summary" | "description" | "level" | "artwork"> & { categoryId: string };
export type LessonDetails = Pick<typeof lessons.$inferSelect, "title" | "kind" | "videoUrl" | "isPreview" | "durationMinutes" | "body">;

const isInstructor = async (tx: Reader, userId: string) => {
  const [user] = await tx.select({ role: users.role, disabledAt: users.disabledAt }).from(users).where(eq(users.id, userId));
  return Boolean(user && !user.disabledAt && user.role !== "student");
};

/** Locks a course for its owner. Every authoring write starts here. */
export async function lockOwned(tx: Transaction, userId: string, courseId: string) {
  const [course] = await tx.select().from(courses).where(and(eq(courses.id, courseId), eq(courses.ownerId, userId))).for("update");
  if (!course || !await isInstructor(tx, userId)) return refuse("You can’t edit this course.");
  const [working] = await tx.select().from(courseVersions).where(and(eq(courseVersions.courseId, courseId), ne(courseVersions.state, "published")));
  return { course, working };
}

export async function lockDraft(tx: Transaction, userId: string, courseId: string) {
  const { course, working } = await lockOwned(tx, userId, courseId);
  if (!working) return refuse("Start a revision to change a published course.");
  if (working.state === "in_review") return refuse("Withdraw the submission before editing.");
  return { course, version: working };
}

async function updateDuration(tx: Transaction, versionId: string) {
  const total = tx.select({ total: sql`coalesce(sum(${lessons.durationMinutes}), 0)` }).from(lessons)
    .innerJoin(courseModules, eq(courseModules.id, lessons.moduleId)).where(eq(courseModules.versionId, versionId));
  await tx.update(courseVersions).set({ durationMinutes: sql`(${total})` }).where(eq(courseVersions.id, versionId));
}

const slugBase = (title: string) => title.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 100).replace(/-+$/, "") || "course";

export async function createCourse(userId: string, details: CourseDetails) {
  const { categoryId, ...content } = details;
  return database().transaction(async (tx) => {
    if (!await isInstructor(tx, userId)) return refuse("Only instructors can create courses.");
    const base = slugBase(details.title);
    const insert = (slug: string) => tx.insert(courses).values({ slug, categoryId, ownerId: userId }).onConflictDoNothing().returning({ id: courses.id });
    const [course] = await insert(base).then((rows) => rows.length ? rows : insert(`${base}-${randomBytes(4).toString("hex")}`));
    await tx.insert(courseVersions).values({ ...content, courseId: course.id, number: 1 });
    return course.id;
  });
}

export async function updateDetails(userId: string, courseId: string, details: CourseDetails) {
  const { categoryId, ...content } = details;
  await database().transaction(async (tx) => {
    const { course, version } = await lockDraft(tx, userId, courseId);
    await tx.update(courseVersions).set(content).where(eq(courseVersions.id, version.id));
    if (categoryId !== course.categoryId) {
      // The topic belongs to the course, so changing it would skip review once it's live.
      if (course.status !== "draft") refuse("The topic can’t change after a course is published.");
      await tx.update(courses).set({ categoryId }).where(eq(courses.id, courseId));
    }
  });
}

export async function addModule(userId: string, courseId: string, title: string) {
  await database().transaction(async (tx) => {
    const { version } = await lockDraft(tx, userId, courseId);
    const [{ total, last }] = await tx.select({ total: count(), last: max(courseModules.position) }).from(courseModules).where(eq(courseModules.versionId, version.id));
    if (total >= 50) refuse("A course can have up to 50 modules.");
    await tx.insert(courseModules).values({ versionId: version.id, title, position: (last ?? 0) + 1 });
  });
}

async function ownModule(tx: Transaction, versionId: string, moduleId: string) {
  const [module] = await tx.select().from(courseModules).where(and(eq(courseModules.id, moduleId), eq(courseModules.versionId, versionId)));
  return module ?? refuse("That module isn’t part of this draft.");
}

export async function ownLesson(tx: Transaction, versionId: string, lessonId: string) {
  const [row] = await tx.select({ lesson: lessons }).from(lessons).innerJoin(courseModules, eq(courseModules.id, lessons.moduleId))
    .where(and(eq(lessons.id, lessonId), eq(courseModules.versionId, versionId)));
  return row?.lesson ?? refuse("That lesson isn’t part of this draft.");
}

export async function renameModule(userId: string, courseId: string, moduleId: string, title: string) {
  await database().transaction(async (tx) => {
    const { version } = await lockDraft(tx, userId, courseId);
    await ownModule(tx, version.id, moduleId);
    await tx.update(courseModules).set({ title }).where(eq(courseModules.id, moduleId));
  });
}

export async function deleteModule(userId: string, courseId: string, moduleId: string) {
  await database().transaction(async (tx) => {
    const { version } = await lockDraft(tx, userId, courseId);
    await ownModule(tx, version.id, moduleId);
    await tx.delete(courseModules).where(eq(courseModules.id, moduleId));
    await updateDuration(tx, version.id);
  });
}

/** Swaps an item with its neighbor. Position 1000000 is a free slot for the swap. */
export async function swap(rows: { id: string; position: number }[], id: string, direction: "up" | "down", move: (id: string, position: number) => Promise<unknown>) {
  const index = rows.findIndex((row) => row.id === id);
  const other = rows[index + (direction === "up" ? -1 : 1)];
  if (index < 0 || !other) return;
  const row = rows[index];
  await move(row.id, 1_000_000);
  await move(other.id, row.position);
  await move(row.id, other.position);
}

export async function moveModule(userId: string, courseId: string, moduleId: string, direction: "up" | "down") {
  await database().transaction(async (tx) => {
    const { version } = await lockDraft(tx, userId, courseId);
    await ownModule(tx, version.id, moduleId);
    const rows = await tx.select({ id: courseModules.id, position: courseModules.position }).from(courseModules)
      .where(eq(courseModules.versionId, version.id)).orderBy(asc(courseModules.position));
    await swap(rows, moduleId, direction, (id, position) => tx.update(courseModules).set({ position }).where(eq(courseModules.id, id)));
  });
}

export async function addLesson(userId: string, courseId: string, moduleId: string, title: string) {
  return database().transaction(async (tx) => {
    const { version } = await lockDraft(tx, userId, courseId);
    await ownModule(tx, version.id, moduleId);
    const [{ total, last }] = await tx.select({ total: count(), last: max(lessons.position) }).from(lessons).where(eq(lessons.moduleId, moduleId));
    if (total >= 100) refuse("A module can have up to 100 lessons.");
    const [lesson] = await tx.insert(lessons).values({ moduleId, title, position: (last ?? 0) + 1, durationMinutes: 5 }).returning({ id: lessons.id });
    await updateDuration(tx, version.id);
    return lesson.id;
  });
}

export async function updateLesson(userId: string, courseId: string, lessonId: string, details: LessonDetails) {
  await database().transaction(async (tx) => {
    const { version } = await lockDraft(tx, userId, courseId);
    await ownLesson(tx, version.id, lessonId);
    if (details.kind === "video" && !videoEmbedUrl(details.videoUrl)) refuse("Use a YouTube or Vimeo link that starts with https://.");
    await tx.update(lessons).set({ ...details, videoUrl: details.kind === "video" ? details.videoUrl : null }).where(eq(lessons.id, lessonId));
    await updateDuration(tx, version.id);
  });
}

export async function deleteLesson(userId: string, courseId: string, lessonId: string) {
  await database().transaction(async (tx) => {
    const { version } = await lockDraft(tx, userId, courseId);
    await ownLesson(tx, version.id, lessonId);
    await tx.delete(lessons).where(eq(lessons.id, lessonId));
    await updateDuration(tx, version.id);
  });
}

export async function moveLesson(userId: string, courseId: string, lessonId: string, direction: "up" | "down") {
  await database().transaction(async (tx) => {
    const { version } = await lockDraft(tx, userId, courseId);
    const lesson = await ownLesson(tx, version.id, lessonId);
    const rows = await tx.select({ id: lessons.id, position: lessons.position }).from(lessons)
      .where(eq(lessons.moduleId, lesson.moduleId)).orderBy(asc(lessons.position));
    await swap(rows, lessonId, direction, (id, position) => tx.update(lessons).set({ position }).where(eq(lessons.id, id)));
  });
}

/** Everything in a version, for the editor, preview, and review pages. Callers check access first. */
export async function versionContent(db: Reader, versionId: string) {
  const modules = await db.select({ id: courseModules.id, title: courseModules.title }).from(courseModules)
    .where(eq(courseModules.versionId, versionId)).orderBy(asc(courseModules.position));
  const rows = modules.length ? await db.select().from(lessons)
    .where(inArray(lessons.moduleId, modules.map((module) => module.id))).orderBy(asc(lessons.position)) : [];
  return modules.map((module) => ({ ...module, lessons: rows.filter((lesson) => lesson.moduleId === module.id) }));
}

/** What still blocks a submission, in the instructor's words. */
export function submissionProblems(version: { title: string; summary: string; description: string }, modules: Awaited<ReturnType<typeof versionContent>>, sets: Awaited<ReturnType<typeof questionSets>>) {
  const problems: string[] = [];
  const symbols = unprintable(version.title);
  if (symbols) problems.push(`Take “${symbols}” out of the title. Certificates can’t show it.`);
  if (!version.summary.trim()) problems.push("Add a summary.");
  if (!version.description.trim()) problems.push("Add a description.");
  if (!modules.length) problems.push("Add at least one module.");
  for (const module of modules) {
    if (!module.lessons.length) problems.push(`Add a lesson to “${module.title}”.`);
    for (const lesson of module.lessons) {
      if (lesson.kind === "article" && !lesson.body.trim()) problems.push(`Write the content of “${lesson.title}”.`);
      if (lesson.kind === "video" && !videoEmbedUrl(lesson.videoUrl)) problems.push(`Add a working video link to “${lesson.title}”.`);
      if (sets.some((set) => set.lessonId === lesson.id && !set.questions.length)) problems.push(`Add a question to the quiz in “${lesson.title}”.`);
    }
  }
  if (sets.some((set) => !set.lessonId && !set.questions.length)) problems.push("Add a question to the final exam.");
  return problems;
}

export async function submitForReview(userId: string, courseId: string) {
  await database().transaction(async (tx) => {
    const { version } = await lockDraft(tx, userId, courseId);
    const problems = submissionProblems(version, await versionContent(tx, version.id), await questionSets(tx, version.id));
    if (problems.length) refuse(problems.join(" "));
    await tx.update(courseVersions).set({ state: "in_review", submittedAt: new Date(), reviewedAt: null, reviewedBy: null, feedback: "" }).where(eq(courseVersions.id, version.id));
    await recordAudit(tx, { actorId: userId, action: "course.submitted", targetType: "course", targetId: courseId, detail: { version: version.number } });
  });
}

export async function withdrawSubmission(userId: string, courseId: string) {
  await database().transaction(async (tx) => {
    const { working } = await lockOwned(tx, userId, courseId);
    if (working?.state !== "in_review") return refuse("This course isn’t in review.");
    await tx.update(courseVersions).set({ state: "draft", submittedAt: null }).where(eq(courseVersions.id, working.id));
    await recordAudit(tx, { actorId: userId, action: "course.withdrawn", targetType: "course", targetId: courseId, detail: { version: working.number } });
  });
}

/** Copies the published version into a new draft. Learners keep the version they started. */
export async function startRevision(userId: string, courseId: string) {
  await database().transaction(async (tx) => {
    const { course, working } = await lockOwned(tx, userId, courseId);
    if (working) return;
    if (course.status !== "published" || !course.publishedVersionId) return refuse("Only a published course can be revised.");
    const [source] = await tx.select().from(courseVersions).where(eq(courseVersions.id, course.publishedVersionId));
    const [{ last }] = await tx.select({ last: max(courseVersions.number) }).from(courseVersions).where(eq(courseVersions.courseId, courseId));
    const { title, summary, description, level, artwork, durationMinutes } = source;
    const [draft] = await tx.insert(courseVersions)
      .values({ courseId, number: (last ?? 0) + 1, title, summary, description, level, artwork, durationMinutes }).returning({ id: courseVersions.id });
    const lessonCopies = new Map<string, string>();
    for (const [index, module] of (await versionContent(tx, source.id)).entries()) {
      const [copy] = await tx.insert(courseModules).values({ versionId: draft.id, title: module.title, position: index + 1 }).returning({ id: courseModules.id });
      if (module.lessons.length) {
        await tx.insert(lessons).values(module.lessons.map((lesson) => {
          const id = randomUUID();
          lessonCopies.set(lesson.id, id);
          return { ...lesson, id, moduleId: copy.id };
        }));
      }
    }
    for (const { id: _, questions, lessonId, ...settings } of await questionSets(tx, source.id)) {
      const [copy] = await tx.insert(assessments)
        .values({ ...settings, versionId: draft.id, lessonId: lessonId && lessonCopies.get(lessonId)! }).returning({ id: assessments.id });
      if (questions.length) await tx.insert(assessmentQuestions).values(questions.map(({ id: _, ...question }) => ({ ...question, assessmentId: copy.id })));
    }
  });
}

/** Discards a draft. A course that was never published goes with it. */
export async function deleteDraft(userId: string, courseId: string) {
  return database().transaction(async (tx) => {
    const { course, version } = await lockDraft(tx, userId, courseId);
    await tx.delete(courseVersions).where(eq(courseVersions.id, version.id));
    if (course.status === "draft") await tx.delete(courses).where(eq(courses.id, courseId));
    return course.status === "draft";
  });
}

export async function archiveCourse(userId: string, courseId: string) {
  await database().transaction(async (tx) => {
    const { course, working } = await lockOwned(tx, userId, courseId);
    if (course.status !== "published") return refuse("Only a published course can be archived.");
    if (working) return refuse("Finish or delete the open revision first.");
    await tx.update(courses).set({ status: "archived" }).where(eq(courses.id, courseId));
    await recordAudit(tx, { actorId: userId, action: "course.archived", targetType: "course", targetId: courseId });
  });
}

export async function listOwnedCourses(userId: string) {
  const db = database();
  const learners = db.select({ courseId: enrollments.courseId, learners: count().as("learners") }).from(enrollments)
    .where(ne(enrollments.status, "canceled")).groupBy(enrollments.courseId).as("learners");
  const rows = await db.select({
    id: courses.id, slug: courses.slug, status: courses.status, title: courseVersions.title, state: courseVersions.state,
    feedback: courseVersions.feedback, learners: sql<number>`coalesce(${learners.learners}, 0)`.mapWith(Number),
  }).from(courses).innerJoin(courseVersions, eq(courseVersions.courseId, courses.id)).leftJoin(learners, eq(learners.courseId, courses.id))
    .where(eq(courses.ownerId, userId)).orderBy(asc(courses.id), desc(courseVersions.number));
  // Rows are newest version first, so the first row for a course is the one being worked on.
  return rows.filter((row, index) => rows[index - 1]?.id !== row.id).sort((a, b) => a.title.localeCompare(b.title));
}

/** A course as its owner sees it, or null for anyone else. */
export async function getOwnedCourse(userId: string, courseId: string) {
  const db = database();
  const [course] = await db.select().from(courses).where(and(eq(courses.id, courseId), eq(courses.ownerId, userId)));
  if (!course) return null;
  const [version] = await db.select().from(courseVersions).where(eq(courseVersions.courseId, courseId)).orderBy(desc(courseVersions.number)).limit(1);
  return { course, version, modules: await versionContent(db, version.id), sets: await questionSets(db, version.id) };
}

export const listCategories = () => database().select({ id: categories.id, name: categories.name }).from(categories).orderBy(asc(categories.name));

// Review

export async function listReviews() {
  return database().select({
    id: courseVersions.id, title: courseVersions.title, number: courseVersions.number, submittedAt: courseVersions.submittedAt, owner: users.name,
  }).from(courseVersions).innerJoin(courses, eq(courses.id, courseVersions.courseId)).leftJoin(users, eq(users.id, courses.ownerId))
    .where(eq(courseVersions.state, "in_review")).orderBy(asc(courseVersions.submittedAt)).limit(100);
}

export async function getReview(versionId: string) {
  const db = database();
  const [row] = await db.select({ version: courseVersions, courseId: courses.id, slug: courses.slug, status: courses.status, ownerId: courses.ownerId, owner: users.name, category: categories.name })
    .from(courseVersions).innerJoin(courses, eq(courses.id, courseVersions.courseId)).innerJoin(categories, eq(categories.id, courses.categoryId))
    .leftJoin(users, eq(users.id, courses.ownerId)).where(and(eq(courseVersions.id, versionId), eq(courseVersions.state, "in_review")));
  return row ? { ...row, modules: await versionContent(db, versionId), sets: await questionSets(db, versionId) } : null;
}

/**
 * Publishes or returns a submission. Permission and state are rechecked under the
 * course lock. submittedAt identifies the submission the reviewer read, so one that
 * was withdrawn, edited, and resubmitted meanwhile can't be published unseen.
 */
export async function decideReview(actorId: string, versionId: string, submittedAt: string, decision: { publish: true } | { publish: false; feedback: string }) {
  await database().transaction(async (tx) => {
    const [found] = await tx.select({ courseId: courseVersions.courseId }).from(courseVersions).where(eq(courseVersions.id, versionId));
    if (!found) return refuse("This submission no longer exists.");
    const [course] = await tx.select().from(courses).where(eq(courses.id, found.courseId)).for("update");
    if (!course) return refuse("This submission no longer exists.");
    const [version] = await tx.select().from(courseVersions).where(eq(courseVersions.id, versionId));
    const access = await staffPermissions(tx, actorId);
    if (!access.permissions.has("reviews_decide")) return refuse("You don’t have permission to decide reviews.");
    if (course.ownerId === actorId && !access.superuser) return refuse("Another reviewer must decide on your own course.");
    if (version?.state !== "in_review") return refuse("This submission was already decided or withdrawn.");
    if (version.submittedAt?.toISOString() !== submittedAt) return refuse("The instructor resubmitted this course. Reload the page and review it again.");

    const reviewed = { reviewedAt: new Date(), reviewedBy: actorId };
    const detail = { version: version.number };
    if (decision.publish) {
      await tx.update(courseVersions).set({ state: "published", feedback: "", ...reviewed }).where(eq(courseVersions.id, versionId));
      await tx.update(courses).set({ status: "published", publishedVersionId: versionId, publishedAt: course.publishedAt ?? new Date() }).where(eq(courses.id, course.id));
      await recordAudit(tx, { actorId, action: "course.published", targetType: "course", targetId: course.id, detail });
    } else {
      await tx.update(courseVersions).set({ state: "draft", feedback: decision.feedback, submittedAt: null, ...reviewed }).where(eq(courseVersions.id, versionId));
      await recordAudit(tx, { actorId, action: "course.returned", targetType: "course", targetId: course.id, detail: { ...detail, feedback: decision.feedback } });
    }
  });
}
