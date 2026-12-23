import "server-only";

import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, inArray, max, ne, sql } from "drizzle-orm";
import { recordAudit } from "@/audit/record";
import { database, type Database } from "@/db/client";
import { articleImages, articleReports, articles, articleSections, articleVersions, authorProfiles, topics, users, type ArticleCopy, type trustLevels } from "@/db/schema";
import { keepDiagrams, loadDiagrams } from "@/content/diagrams";
import { deleteImages } from "@/content/image-store";
import { imageKey, imageSizes } from "@/content/images";
import { findMedia } from "@/content/markdown";
import { staffPermissions } from "@/staff/permissions";
import { countWords, handleProblem, newSection, sectionSlug, slugify } from "./text";

export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
type Reader = Pick<Database, "select">;
type Section = typeof articleSections.$inferSelect;

/** An expected refusal whose message is safe to show. */
export class ArticleError extends Error {
  constructor(message: string, readonly field?: string) { super(message); }
}
/** `field` names the input to show the message under. */
export const refuse: (message: string, field?: string) => never = (message: string, field?: string): never => { throw new ArticleError(message, field); };

export const maxSections = 50;

// Locks are always taken in one order, author and then article, so two changes can't wait on each other.

async function lockAuthor(tx: Transaction, userId: string) {
  const [row] = await tx.select({ profile: authorProfiles, disabledAt: users.disabledAt, verified: users.emailVerified })
    .from(authorProfiles).innerJoin(users, eq(users.id, authorProfiles.userId)).where(eq(authorProfiles.userId, userId)).for("update", { of: authorProfiles });
  return row && !row.disabledAt && row.verified ? row.profile : null;
}

/** Locks an article for its author. Every author's change to an article starts here. */
async function lockOwned(tx: Transaction, userId: string, articleId: string) {
  const author = await lockAuthor(tx, userId);
  const [article] = author ? await tx.select().from(articles).where(and(eq(articles.id, articleId), eq(articles.authorId, userId))).for("update") : [];
  if (!author || !article) return refuse("You can’t edit this article.");
  if (article.status === "removed") return refuse("This article was removed by our staff, so it can’t be changed.");
  const [working] = await tx.select().from(articleVersions).where(and(eq(articleVersions.articleId, articleId), ne(articleVersions.state, "published")));
  return { author, article, working };
}

async function lockDraft(tx: Transaction, userId: string, articleId: string) {
  const owned = await lockOwned(tx, userId, articleId);
  if (!owned.working) return refuse("Start an update to change a published article.");
  if (owned.working.state === "in_review") return refuse("Withdraw the article from review before editing.");
  await tx.update(articleVersions).set({ updatedAt: new Date() }).where(eq(articleVersions.id, owned.working.id));
  return { ...owned, version: owned.working };
}

// Authors

export type ProfileDetails = { handle: string; publicName: string; bio: string; website: string | null };

/** Creates or updates someone's public profile. The handle is fixed once an article has been published under it. */
export async function saveProfile(userId: string, { handle, ...details }: ProfileDetails) {
  const problem = handleProblem(handle);
  if (problem) refuse(problem, "handle");
  await database().transaction(async (tx) => {
    const [user] = await tx.select({ id: users.id }).from(users)
      .where(and(eq(users.id, userId), eq(users.emailVerified, true), sql`${users.disabledAt} is null`)).for("update");
    if (!user) return refuse("Verify your email before you write.");
    const current = await lockAuthor(tx, userId);
    if (current && current.handle !== handle) {
      const [published] = await tx.select({ id: articles.id }).from(articles).where(and(eq(articles.authorId, userId), ne(articles.status, "draft"))).limit(1);
      if (published) refuse("Your handle can’t change after you publish, because links to your page use it.", "handle");
    }
    const [taken] = await tx.select({ userId: authorProfiles.userId }).from(authorProfiles).where(and(eq(authorProfiles.handle, handle), ne(authorProfiles.userId, userId)));
    if (taken) refuse("That handle isn’t available.", "handle");
    // The unique handle still decides if two people ask at the same moment.
    const saved = current
      ? await tx.update(authorProfiles).set({ handle, ...details }).where(eq(authorProfiles.userId, userId)).returning({ userId: authorProfiles.userId })
      : await tx.insert(authorProfiles).values({ userId, handle, ...details }).onConflictDoNothing().returning({ userId: authorProfiles.userId });
    if (!saved.length) refuse("That handle isn’t available.", "handle");
  });
}

export async function getProfile(userId: string) {
  const [profile] = await database().select().from(authorProfiles).where(eq(authorProfiles.userId, userId));
  return profile ?? null;
}

export const activeTopics = () => database().select({ id: topics.id, slug: topics.slug, name: topics.name }).from(topics)
  .where(eq(topics.active, true)).orderBy(asc(topics.position), asc(topics.name));

async function checkTopic(tx: Reader, topicId: string) {
  const [topic] = await tx.select({ id: topics.id }).from(topics).where(and(eq(topics.id, topicId), eq(topics.active, true)));
  if (!topic) refuse("Choose a topic from the list.", "topicId");
}

// Writing

export async function createArticle(userId: string, { title, topicId }: { title: string; topicId: string }) {
  return database().transaction(async (tx) => {
    const author = await lockAuthor(tx, userId);
    if (!author) return refuse("Set up your public profile first.");
    if (author.trust === "blocked") return refuse("Your account can’t publish articles.");
    await checkTopic(tx, topicId);
    const base = slugify(title, "article");
    const insert = (slug: string) => tx.insert(articles).values({ slug, authorId: userId }).onConflictDoNothing().returning({ id: articles.id });
    const [article] = await insert(base).then((rows) => rows.length ? rows : insert(`${base}-${randomBytes(4).toString("hex")}`));
    await tx.insert(articleVersions).values({ articleId: article.id, number: 1, title, topicId });
    return article.id;
  });
}

export type ArticleDetails = { title: string; summary: string; topicId: string; slug: string };

export async function updateDetails(userId: string, articleId: string, { slug, ...content }: ArticleDetails) {
  await database().transaction(async (tx) => {
    const { article, version } = await lockDraft(tx, userId, articleId);
    // An article may stay in a topic that has since been retired.
    if (content.topicId !== version.topicId) await checkTopic(tx, content.topicId);
    if (slug !== article.slug) {
      if (article.status !== "draft") refuse("The address can’t change after an article is published.");
      if (!slug || slugify(slug, "") !== slug) refuse("Use lowercase letters, numbers and single hyphens in the address.", "slug");
      const [taken] = await tx.select({ id: articles.id }).from(articles).where(eq(articles.slug, slug));
      if (taken) refuse("Another article has that address.", "slug");
      await tx.update(articles).set({ slug }).where(eq(articles.id, articleId));
    }
    await tx.update(articleVersions).set(content).where(eq(articleVersions.id, version.id));
  });
}

const sectionsOf = (db: Reader, versionId: string) => db.select().from(articleSections).where(eq(articleSections.versionId, versionId)).orderBy(asc(articleSections.position));

async function ownSection(tx: Transaction, versionId: string, sectionId: string) {
  const sections = await sectionsOf(tx, versionId);
  return { sections, section: sections.find((row) => row.id === sectionId) ?? refuse("That section isn’t part of this draft.") };
}

export async function addSection(userId: string, articleId: string, title: string) {
  return database().transaction(async (tx) => {
    const { version } = await lockDraft(tx, userId, articleId);
    const sections = await sectionsOf(tx, version.id);
    if (sections.length >= maxSections) refuse(`An article can have up to ${maxSections} sections.`);
    const [section] = await tx.insert(articleSections).values({
      versionId: version.id, title, slug: sectionSlug(title, sections.map((row) => row.slug)), position: (sections.at(-1)?.position ?? 0) + 1,
    }).returning({ id: articleSections.id });
    return section.id;
  });
}

/** Saves a section and returns its new revision. `revision` is the one the editor loaded. */
export async function updateSection(userId: string, articleId: string, sectionId: string, revision: number, { title, body }: { title: string; body: string }) {
  return database().transaction(async (tx) => {
    const { version } = await lockDraft(tx, userId, articleId);
    const { sections, section } = await ownSection(tx, version.id, sectionId);
    if (section.revision !== revision) return refuse("This section was changed in another tab. Copy your text, then reload the page.");
    const slug = title === section.title ? section.slug : sectionSlug(title, sections.filter((row) => row.id !== sectionId).map((row) => row.slug));
    const media = findMedia(body);
    await tx.update(articleSections).set({ title, slug, body, wordCount: countWords(body), codeCount: media.code, diagramCount: media.diagrams.length, revision: revision + 1 }).where(eq(articleSections.id, sectionId));
    return revision + 1;
  });
}

export async function deleteSection(userId: string, articleId: string, sectionId: string) {
  await database().transaction(async (tx) => {
    const { version } = await lockDraft(tx, userId, articleId);
    await ownSection(tx, version.id, sectionId);
    await tx.delete(articleSections).where(eq(articleSections.id, sectionId));
  });
}

/** Swaps a section with its neighbor. Position 1000000 is a free slot for the swap. */
export async function moveSection(userId: string, articleId: string, sectionId: string, direction: "up" | "down") {
  await database().transaction(async (tx) => {
    const { version } = await lockDraft(tx, userId, articleId);
    const { sections, section } = await ownSection(tx, version.id, sectionId);
    const other = sections[sections.indexOf(section) + (direction === "up" ? -1 : 1)];
    if (!other) return;
    const move = (id: string, position: number) => tx.update(articleSections).set({ position }).where(eq(articleSections.id, id));
    await move(section.id, 1_000_000);
    await move(other.id, section.position);
    await move(section.id, other.position);
  });
}

export type Problem = { message: string; section?: { id: string; title: string }; line?: number };

/** What still blocks one section, with the line each problem is on. */
export async function sectionProblems(db: Pick<Database, "select" | "insert">, articleId: string, { id: sectionId, title, body }: Pick<Section, "id" | "title" | "body">) {
  const problems: Problem[] = [];
  const add = (message: string, line?: number) => problems.push({ message, line, section: { id: sectionId, title } });
  if (title === newSection) add("Give this section a title.");
  if (!body.trim()) add("Write something in this section.");
  const media = findMedia(body);
  const [diagrams, images] = [await loadDiagrams(db, media.diagrams.map((item) => item.source)), await imageSizes(db, articleId, media.images.map((item) => item.id))];
  for (const { source, alt, line } of media.diagrams) {
    const drawn = diagrams.get(source)!;
    if ("error" in drawn) add(`Fix the diagram: ${drawn.summary}`, line + (drawn.line ?? 0));
    if (!alt) add('Describe the diagram with alt="…".', line);
  }
  for (const { id, alt, line } of media.images) {
    if (!id || !images.has(id)) add("Upload this image. Images from other sites aren’t shown.", line);
    else if (!alt) add("Describe the image between its square brackets.", line);
  }
  return problems.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
}

/** What still blocks publishing, in the author's words. */
export async function publishingProblems(db: Pick<Database, "select" | "insert">, articleId: string, version: { summary: string }, sections: Pick<Section, "id" | "title" | "body">[]) {
  const problems: Problem[] = [];
  if (!version.summary.trim()) problems.push({ message: "Add a summary." });
  if (!sections.length) problems.push({ message: "Add at least one section." });
  for (const section of sections) problems.push(...await sectionProblems(db, articleId, section));
  return problems;
}

/** Names the section, and the line in it, before what is wrong. */
export const problemText = ({ message, section, line }: Problem) => section ? `“${section.title}”${line ? `, line ${line}` : ""}: ${message}` : message;

const goLive = async (tx: Transaction, article: typeof articles.$inferSelect, versionId: string, now: Date) => {
  await tx.update(articles).set({ status: "published", publishedVersionId: versionId, firstPublishedAt: article.firstPublishedAt ?? now, lastPublishedAt: now }).where(eq(articles.id, article.id));
  const sections = await sectionsOf(tx, versionId);
  const [version] = await tx.select().from(articleVersions).where(eq(articleVersions.id, versionId));
  // PostgreSQL limits how much one row can index, so only the start of a very long article's text counts.
  const text = sections.map((section) => section.body).join("\n").slice(0, 200_000);
  await tx.update(articles).set({
    search: sql`setweight(to_tsvector('english', ${version.title}), 'A') || setweight(to_tsvector('english', ${[version.summary, ...sections.map((section) => section.title)].join("\n")}), 'B') || setweight(to_tsvector('english', ${text}), 'C')`,
  }).where(eq(articles.id, article.id));
  for (const { body } of sections) await keepDiagrams(tx, findMedia(body).diagrams.map((item) => item.source));
};

/** Trusted authors go live at once. Everyone else's article goes to review. */
export async function publishDraft(userId: string, articleId: string): Promise<"published" | "submitted"> {
  return database().transaction(async (tx) => {
    const { author, article, version } = await lockDraft(tx, userId, articleId);
    if (author.trust === "blocked") return refuse("Your account can’t publish articles.");
    const problems = await publishingProblems(tx, articleId, version, await sectionsOf(tx, version.id));
    if (problems.length) refuse(problems.map(problemText).join(" "));
    const now = new Date();
    const target = { targetType: "article", targetId: articleId, detail: { version: version.number } } as const;
    if (author.trust === "trusted") {
      await tx.update(articleVersions).set({ state: "published", feedback: "", returnedCopy: null }).where(eq(articleVersions.id, version.id));
      await goLive(tx, article, version.id, now);
      await recordAudit(tx, { actorId: userId, action: "article.published", ...target });
      return "published";
    }
    const [waiting] = await tx.select({ id: articleVersions.id }).from(articleVersions).innerJoin(articles, eq(articles.id, articleVersions.articleId))
      .where(and(eq(articles.authorId, userId), eq(articleVersions.state, "in_review"))).limit(1);
    if (waiting) refuse("You already have an article in review. You can submit this one after a decision.");
    await tx.update(articleVersions).set({ state: "in_review", submittedAt: now, reviewedAt: null, reviewedBy: null, feedback: "" }).where(eq(articleVersions.id, version.id));
    await recordAudit(tx, { actorId: userId, action: "article.submitted", ...target });
    return "submitted";
  });
}

export async function withdrawSubmission(userId: string, articleId: string) {
  await database().transaction(async (tx) => {
    const { working } = await lockOwned(tx, userId, articleId);
    if (working?.state !== "in_review") return refuse("This article isn’t in review.");
    await tx.update(articleVersions).set({ state: "draft", submittedAt: null }).where(eq(articleVersions.id, working.id));
    await recordAudit(tx, { actorId: userId, action: "article.submission_withdrawn", targetType: "article", targetId: articleId, detail: { version: working.number } });
  });
}

/** Copies the published version into a new draft. Readers keep seeing the published one. */
export async function startUpdate(userId: string, articleId: string) {
  await database().transaction(async (tx) => {
    const { article, working } = await lockOwned(tx, userId, articleId);
    if (working || !article.publishedVersionId) return;
    const [source] = await tx.select().from(articleVersions).where(eq(articleVersions.id, article.publishedVersionId));
    const [{ last }] = await tx.select({ last: max(articleVersions.number) }).from(articleVersions).where(eq(articleVersions.articleId, articleId));
    const { title, summary, topicId } = source;
    const [draft] = await tx.insert(articleVersions).values({ articleId, number: (last ?? 0) + 1, title, summary, topicId }).returning({ id: articleVersions.id });
    const sections = await sectionsOf(tx, source.id);
    await tx.insert(articleSections).values(sections.map(({ id: _, revision: __, ...section }) => ({ ...section, versionId: draft.id })));
  });
}

/** Discards a draft. An article that was never published goes with it, which returns true. */
export async function deleteDraft(userId: string, articleId: string) {
  const images = await database().transaction(async (tx) => {
    const { article, version } = await lockDraft(tx, userId, articleId);
    await tx.delete(articleVersions).where(eq(articleVersions.id, version.id));
    if (article.status !== "draft") return null;
    const rows = await tx.delete(articleImages).where(eq(articleImages.articleId, articleId)).returning({ id: articleImages.id });
    await tx.delete(articles).where(eq(articles.id, articleId));
    return rows;
  });
  // The article is gone either way, so a file left behind isn't worth an error to its author.
  if (images) await deleteImages(images.map(({ id }) => imageKey(articleId, id))).catch((error: unknown) => console.error("Image cleanup failed:", error instanceof Error ? error.message : "unknown error"));
  return images !== null;
}

/** Lets an author take their article down, or put it back. */
export async function setWithdrawn(userId: string, articleId: string, withdrawn: boolean) {
  await database().transaction(async (tx) => {
    const { author, article } = await lockOwned(tx, userId, articleId);
    if (article.status !== (withdrawn ? "published" : "withdrawn")) return refuse(withdrawn ? "This article isn’t published." : "This article isn’t taken down.");
    if (!withdrawn && author.trust === "blocked") return refuse("Your account can’t publish articles.");
    await tx.update(articles).set({ status: withdrawn ? "withdrawn" : "published" }).where(eq(articles.id, articleId));
    await recordAudit(tx, { actorId: userId, action: withdrawn ? "article.withdrawn" : "article.republished", targetType: "article", targetId: articleId });
  });
}

/** An author's articles with their newest version, the last edited first. */
export async function listOwnedArticles(userId: string) {
  const rows = await database().selectDistinctOn([articles.id], {
    id: articles.id, slug: articles.slug, status: articles.status, title: articleVersions.title, state: articleVersions.state, feedback: articleVersions.feedback, topic: topics.name,
    versionId: articleVersions.id, edited: articleVersions.updatedAt,
  }).from(articles).innerJoin(articleVersions, eq(articleVersions.articleId, articles.id)).innerJoin(topics, eq(topics.id, articleVersions.topicId))
    .where(eq(articles.authorId, userId)).orderBy(asc(articles.id), desc(articleVersions.number));
  const sections = rows.length ? await database().select({
    versionId: articleSections.versionId, key: articleSections.key, slug: articleSections.slug, title: articleSections.title,
    wordCount: articleSections.wordCount, codeCount: articleSections.codeCount, diagramCount: articleSections.diagramCount,
  }).from(articleSections).where(inArray(articleSections.versionId, rows.map((row) => row.versionId))).orderBy(asc(articleSections.position)) : [];
  return rows.sort((a, b) => b.edited.getTime() - a.edited.getTime()).map((row) => ({ ...row, sections: sections.filter((section) => section.versionId === row.versionId) }));
}

/** An article as its author sees it, or null for anyone else. */
export async function getOwnedArticle(userId: string, articleId: string) {
  const db = database();
  const [article] = await db.select().from(articles).where(and(eq(articles.id, articleId), eq(articles.authorId, userId)));
  if (!article) return null;
  const [{ version, topic }] = await db.select({ version: articleVersions, topic: topics.name }).from(articleVersions).innerJoin(topics, eq(topics.id, articleVersions.topicId))
    .where(eq(articleVersions.articleId, articleId)).orderBy(desc(articleVersions.number)).limit(1);
  return { article, version, topic, sections: await sectionsOf(db, version.id) };
}

// Review and moderation. Callers check the staff session; permission is rechecked here.

export async function listReviews() {
  return database().select({
    id: articleVersions.id, title: articleVersions.title, number: articleVersions.number, submittedAt: articleVersions.submittedAt, author: authorProfiles.publicName, topic: topics.name,
    returned: sql<boolean>`${articleVersions.returnedCopy} is not null`, trust: authorProfiles.trust,
  }).from(articleVersions).innerJoin(articles, eq(articles.id, articleVersions.articleId)).innerJoin(authorProfiles, eq(authorProfiles.userId, articles.authorId))
    .innerJoin(topics, eq(topics.id, articleVersions.topicId)).where(eq(articleVersions.state, "in_review")).orderBy(asc(articleVersions.submittedAt)).limit(100);
}

export async function getReview(versionId: string) {
  const db = database();
  const [row] = await db.select({ version: articleVersions, article: articles, author: authorProfiles, topic: topics.name })
    .from(articleVersions).innerJoin(articles, eq(articles.id, articleVersions.articleId)).innerJoin(authorProfiles, eq(authorProfiles.userId, articles.authorId))
    .innerJoin(topics, eq(topics.id, articleVersions.topicId)).where(and(eq(articleVersions.id, versionId), eq(articleVersions.state, "in_review")));
  if (!row) return null;
  // Compared with what a reviewer last read, or with what readers see now.
  const { returnedCopy } = row.version;
  const { publishedVersionId } = row.article;
  const before = returnedCopy ? { ...returnedCopy, kind: "returned" as const } : publishedVersionId ? { ...await copyOf(db, publishedVersionId), kind: "published" as const } : null;
  return { ...row, before, sections: await sectionsOf(db, versionId) };
}

async function copyOf(db: Reader, versionId: string): Promise<ArticleCopy> {
  const [{ title, summary }] = await db.select({ title: articleVersions.title, summary: articleVersions.summary }).from(articleVersions).where(eq(articleVersions.id, versionId));
  return { title, summary, sections: (await sectionsOf(db, versionId)).map((section) => ({ key: section.key, title: section.title, body: section.body })) };
}

/** Where to write to an article's author, and what about. */
export async function authorContact(articleId: string) {
  const [row] = await database().select({ email: users.email, slug: articles.slug, disabledAt: users.disabledAt })
    .from(articles).innerJoin(users, eq(users.id, articles.authorId)).where(eq(articles.id, articleId));
  return row && !row.disabledAt ? row : null;
}

/** Locks an article and its author for a member of staff. */
async function lockForStaff(tx: Transaction, articleId: string) {
  const [found] = await tx.select({ authorId: articles.authorId }).from(articles).where(eq(articles.id, articleId));
  if (!found) return refuse("This article no longer exists.");
  const [author] = await tx.select().from(authorProfiles).where(eq(authorProfiles.userId, found.authorId)).for("update");
  const [article] = await tx.select().from(articles).where(eq(articles.id, articleId)).for("update");
  if (!article) return refuse("This article no longer exists.");
  return { author, article };
}

/**
 * Publishes or returns a submission. submittedAt identifies the one the reviewer
 * read, so an article that was withdrawn, edited and submitted again meanwhile
 * can't be published unseen. A first approval makes the author trusted.
 */
export async function decideReview(actorId: string, versionId: string, submittedAt: string, decision: { publish: true } | { publish: false; feedback: string }) {
  return database().transaction(async (tx) => {
    const [found] = await tx.select({ articleId: articleVersions.articleId }).from(articleVersions).where(eq(articleVersions.id, versionId));
    if (!found) return refuse("This submission no longer exists.");
    const { author, article } = await lockForStaff(tx, found.articleId);
    const [version] = await tx.select().from(articleVersions).where(eq(articleVersions.id, versionId));
    const access = await staffPermissions(tx, actorId);
    if (!access.permissions.has("reviews_decide")) return refuse("You don’t have permission to decide reviews.");
    if (article.authorId === actorId && !access.superuser) return refuse("Another reviewer must decide on your own article.");
    if (version?.state !== "in_review") return refuse("This submission was already decided or withdrawn.");
    if (version.submittedAt?.toISOString() !== submittedAt) return refuse("The author submitted this article again. Reload the page and review it again.");

    const reviewed = { reviewedAt: new Date(), reviewedBy: actorId };
    const target = { targetType: "article", targetId: article.id } as const;
    if (!decision.publish) {
      await tx.update(articleVersions).set({ state: "draft", feedback: decision.feedback, submittedAt: null, returnedCopy: await copyOf(tx, versionId), ...reviewed }).where(eq(articleVersions.id, versionId));
      await recordAudit(tx, { actorId, action: "article.returned", ...target, detail: { version: version.number, feedback: decision.feedback } });
      return article.id;
    }
    if (author.trust === "blocked") return refuse("This author is blocked from publishing.");
    await tx.update(articleVersions).set({ state: "published", feedback: "", returnedCopy: null, ...reviewed }).where(eq(articleVersions.id, versionId));
    await goLive(tx, article, versionId, reviewed.reviewedAt);
    await recordAudit(tx, { actorId, action: "article.published", ...target, detail: { version: version.number } });
    if (author.trust === "new") {
      await tx.update(authorProfiles).set({ trust: "trusted" }).where(eq(authorProfiles.userId, author.userId));
      await recordAudit(tx, { actorId, action: "author.trust_changed", targetType: "person", targetId: author.userId, detail: { from: "new", to: "trusted" } });
    }
    return article.id;
  });
}

export async function lockToModerate(tx: Transaction, actorId: string, articleId: string) {
  const locked = await lockForStaff(tx, articleId);
  const access = await staffPermissions(tx, actorId);
  if (!access.permissions.has("articles_moderate")) return refuse("You don’t have permission to moderate articles.");
  if (locked.article.authorId === actorId && !access.superuser) return refuse("Someone else must decide on your own article.");
  return locked;
}

/** Takes an article away from readers at once, which settles its reports. An update waiting for review goes back to its author. */
export async function removeArticle(actorId: string, articleId: string, reason: string) {
  await database().transaction(async (tx) => {
    const { article } = await lockToModerate(tx, actorId, articleId);
    if (article.status === "draft") return refuse("This article was never published.");
    if (article.status === "removed") return refuse("This article was already removed.");
    await tx.update(articles).set({ status: "removed", removalReason: reason, removedFrom: article.status }).where(eq(articles.id, articleId));
    await tx.update(articleVersions).set({ state: "draft", submittedAt: null }).where(and(eq(articleVersions.articleId, articleId), eq(articleVersions.state, "in_review")));
    await tx.update(articleReports).set({ status: "upheld", decidedAt: new Date(), decidedBy: actorId }).where(and(eq(articleReports.articleId, articleId), eq(articleReports.status, "open")));
    await recordAudit(tx, { actorId, action: "article.removed", targetType: "article", targetId: articleId, detail: { reason } });
  });
}

export async function restoreArticle(actorId: string, articleId: string) {
  await database().transaction(async (tx) => {
    const { article } = await lockToModerate(tx, actorId, articleId);
    if (article.status !== "removed" || !article.removedFrom) return refuse("This article isn’t removed.");
    await tx.update(articles).set({ status: article.removedFrom, removalReason: null, removedFrom: null }).where(eq(articles.id, articleId));
    await recordAudit(tx, { actorId, action: "article.restored", targetType: "article", targetId: articleId });
  });
}

/** Blocking stops new work and returns anything in review. Published articles stay until someone removes them. */
export async function setAuthorTrust(actorId: string, authorId: string, trust: typeof trustLevels[number]) {
  await database().transaction(async (tx) => {
    const [author] = await tx.select().from(authorProfiles).where(eq(authorProfiles.userId, authorId)).for("update");
    const access = await staffPermissions(tx, actorId);
    if (!access.permissions.has("articles_moderate")) return refuse("You don’t have permission to moderate articles.");
    if (!author) return refuse("This person hasn’t set up an author profile.");
    if (authorId === actorId && !access.superuser) return refuse("Someone else must decide on your own publishing rights.");
    if (author.trust === trust) return;
    await tx.update(authorProfiles).set({ trust }).where(eq(authorProfiles.userId, authorId));
    if (trust === "blocked") {
      await tx.update(articleVersions).set({ state: "draft", submittedAt: null }).where(and(
        eq(articleVersions.state, "in_review"), inArray(articleVersions.articleId, tx.select({ id: articles.id }).from(articles).where(eq(articles.authorId, authorId))),
      ));
    }
    await recordAudit(tx, { actorId, action: "author.trust_changed", targetType: "person", targetId: authorId, detail: { from: author.trust, to: trust } });
  });
}
