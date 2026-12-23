import "server-only";

import { and, asc, count, countDistinct, desc, eq, ilike, inArray, min, ne, or, sql } from "drizzle-orm";
import { recordAudit } from "@/audit/record";
import { database } from "@/db/client";
import { articleReports, articles, articleSections, articleVersions, authorProfiles, topics, users, type reportReasons } from "@/db/schema";
import { lockToModerate, refuse } from "./service";

// Reports, and what staff see of an article. Callers check the staff session;
// permission is rechecked with each decision.

/** One open report per person and article. */
export async function reportArticle(userId: string, slug: string, { reason, note }: { reason: typeof reportReasons[number]; note: string }) {
  await database().transaction(async (tx) => {
    // The lock makes this wait for a removal that is under way, which would settle the other reports.
    const [article] = await tx.select({ id: articles.id, authorId: articles.authorId }).from(articles).where(and(eq(articles.slug, slug), eq(articles.status, "published"))).for("share");
    if (!article) return refuse("This article isn’t available any more.");
    if (article.authorId === userId) return refuse("This is your own article. You can change it or take it down under Write.");
    const [added] = await tx.insert(articleReports).values({ articleId: article.id, reporterId: userId, reason, note }).onConflictDoNothing().returning({ id: articleReports.id });
    if (!added) refuse("You already reported this article. Our staff will read your report.");
  });
}

const newest = sql`${articleVersions.number} = (select max(v.number) from article_versions v where v.article_id = ${articles.id})`;

/** Articles with open reports, the longest waiting first. */
export async function listReported() {
  const first = min(articleReports.createdAt);
  return database().select({ id: articles.id, title: articleVersions.title, status: articles.status, author: authorProfiles.publicName, reports: count(articleReports.id), reasons: sql<(typeof reportReasons)[number][]>`array_agg(distinct ${articleReports.reason}::text)`, first })
    .from(articleReports).innerJoin(articles, eq(articles.id, articleReports.articleId)).innerJoin(articleVersions, eq(articleVersions.id, articles.publishedVersionId))
    .innerJoin(authorProfiles, eq(authorProfiles.userId, articles.authorId)).where(eq(articleReports.status, "open"))
    .groupBy(articles.id, articleVersions.title, authorProfiles.publicName).orderBy(asc(first)).limit(100);
}

/** How much is waiting for a decision. */
export async function countWaiting() {
  const db = database();
  const [[reviews], [reports]] = await Promise.all([
    db.select({ value: count() }).from(articleVersions).where(eq(articleVersions.state, "in_review")),
    db.select({ value: countDistinct(articleReports.articleId) }).from(articleReports).where(eq(articleReports.status, "open")),
  ]);
  return { reviews: reviews.value, reports: reports.value };
}

/** What an article just decided on is called and who wrote it, for the note above the queue. */
export async function getDecided(articleId: string) {
  const [row] = await database().select({ title: articleVersions.title, state: articleVersions.state, author: authorProfiles.publicName }).from(articles)
    .innerJoin(articleVersions, eq(articleVersions.articleId, articles.id)).innerJoin(authorProfiles, eq(authorProfiles.userId, articles.authorId)).where(and(eq(articles.id, articleId), newest));
  return row ?? null;
}

/** Published, taken down and removed articles by title, address or author. Drafts are their author's business. */
export async function findForStaff(query: string) {
  const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
  return database().select({ id: articles.id, title: articleVersions.title, status: articles.status, author: authorProfiles.publicName })
    .from(articles).innerJoin(articleVersions, eq(articleVersions.id, articles.publishedVersionId)).innerJoin(authorProfiles, eq(authorProfiles.userId, articles.authorId))
    .where(and(ne(articles.status, "draft"), or(ilike(articleVersions.title, pattern), ilike(articles.slug, pattern), ilike(authorProfiles.publicName, pattern), ilike(authorProfiles.handle, pattern))))
    .orderBy(desc(articles.lastPublishedAt)).limit(50);
}

/** The version readers see, or saw, with its reports. */
export async function getForStaff(articleId: string) {
  const db = database();
  const [row] = await db.select({ article: articles, version: articleVersions, author: authorProfiles, topic: topics.name }).from(articles)
    .innerJoin(articleVersions, eq(articleVersions.id, articles.publishedVersionId)).innerJoin(topics, eq(topics.id, articleVersions.topicId))
    .innerJoin(authorProfiles, eq(authorProfiles.userId, articles.authorId)).where(eq(articles.id, articleId));
  if (!row) return null;
  const [sections, reports] = await Promise.all([
    db.select().from(articleSections).where(eq(articleSections.versionId, row.version.id)).orderBy(asc(articleSections.position)),
    db.select({ id: articleReports.id, reason: articleReports.reason, note: articleReports.note, createdAt: articleReports.createdAt, reporterId: users.id, reporter: users.email })
      .from(articleReports).innerJoin(users, eq(users.id, articleReports.reporterId)).where(and(eq(articleReports.articleId, articleId), eq(articleReports.status, "open"))).orderBy(asc(articleReports.createdAt)).limit(100),
  ]);
  return { ...row, sections, reports };
}

/** Closes only the reports the moderator read, so one that arrived since stays open. */
export async function dismissReports(actorId: string, articleId: string, reportIds: string[]) {
  await database().transaction(async (tx) => {
    await lockToModerate(tx, actorId, articleId);
    const closed = reportIds.length ? await tx.update(articleReports).set({ status: "dismissed", decidedAt: new Date(), decidedBy: actorId })
      .where(and(eq(articleReports.articleId, articleId), eq(articleReports.status, "open"), inArray(articleReports.id, reportIds))).returning({ id: articleReports.id }) : [];
    if (!closed.length) return refuse("These reports were already decided.");
    await recordAudit(tx, { actorId, action: "reports.dismissed", targetType: "article", targetId: articleId, detail: { count: closed.length } });
  });
}

/** Someone's author profile and articles, for staff who look after people. Drafts are only counted. */
export async function getAuthorForStaff(userId: string) {
  const db = database();
  const [profile] = await db.select().from(authorProfiles).where(eq(authorProfiles.userId, userId));
  if (!profile) return null;
  const rows = await db.select({ id: articles.id, title: articleVersions.title, status: articles.status }).from(articles).innerJoin(articleVersions, eq(articleVersions.articleId, articles.id))
    .where(and(eq(articles.authorId, userId), newest)).orderBy(desc(articles.lastPublishedAt)).limit(200);
  return { profile, articles: rows.filter((row) => row.status !== "draft"), drafts: rows.filter((row) => row.status === "draft").length };
}
