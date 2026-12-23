import "server-only";

import { and, desc, eq, inArray, max, ne, sql } from "drizzle-orm";
import { database } from "@/db/client";
import { articles, authorProfiles, savedArticles, sectionReads, topics } from "@/db/schema";
import { findArticles, getArticle, type PublicArticle } from "./public";

/** What one reader has saved and read of an article. */
export async function readerState(userId: string, articleId: string) {
  const db = database();
  const [saved, reads] = await Promise.all([
    db.select({ id: savedArticles.articleId }).from(savedArticles).where(and(eq(savedArticles.userId, userId), eq(savedArticles.articleId, articleId))),
    db.select({ key: sectionReads.sectionKey }).from(sectionReads).where(and(eq(sectionReads.userId, userId), eq(sectionReads.articleId, articleId))),
  ]);
  return { saved: saved.length > 0, read: new Set(reads.map((row) => row.key)) };
}

export async function setSaved(userId: string, slug: string, saved: boolean) {
  const article = await getArticle(slug);
  if (!article) return false;
  if (saved) await database().insert(savedArticles).values({ userId, articleId: article.id }).onConflictDoNothing();
  else await database().delete(savedArticles).where(and(eq(savedArticles.userId, userId), eq(savedArticles.articleId, article.id)));
  return true;
}

/** Marks a section as read. Returns the next section's address, or the end of the article after the last one. */
export async function markRead(userId: string, slug: string, sectionSlug: string) {
  const article = await getArticle(slug);
  const index = article?.sections.findIndex((section) => section.slug === sectionSlug) ?? -1;
  if (!article || index < 0) return null;
  const readAt = new Date();
  await database().insert(sectionReads).values({ userId, articleId: article.id, sectionKey: article.sections[index].key, readAt })
    .onConflictDoUpdate({ target: [sectionReads.userId, sectionReads.articleId, sectionReads.sectionKey], set: { readAt } });
  const next = article.sections[index + 1];
  return next ? `/articles/${slug}/${next.slug}` : `/articles/${slug}#finished`;
}

export type Progress = { read: ReadonlySet<string>; done: number; next: PublicArticle["sections"][number] | undefined };

/** Counts only sections the current version still has. */
export function progressOf(article: PublicArticle, read: ReadonlySet<string>): Progress {
  return { read, done: article.sections.filter((section) => read.has(section.key)).length, next: article.sections.find((section) => !read.has(section.key)) };
}

/** Saved articles, and the ones someone has started or finished, most recent first. */
export async function loadLibrary(userId: string) {
  const db = database();
  const last = max(sectionReads.readAt);
  const [started, saved] = await Promise.all([
    db.select({ id: sectionReads.articleId }).from(sectionReads).innerJoin(articles, and(eq(articles.id, sectionReads.articleId), eq(articles.status, "published")))
      .where(eq(sectionReads.userId, userId)).groupBy(sectionReads.articleId).orderBy(desc(last)).limit(50),
    db.select({ id: savedArticles.articleId }).from(savedArticles).where(eq(savedArticles.userId, userId)).orderBy(desc(savedArticles.createdAt)).limit(200),
  ]);
  const ids = [...new Set([...started, ...saved].map((row) => row.id))];
  if (!ids.length) return { reading: [], finished: [], saved: [] };
  const [items, reads] = await Promise.all([
    findArticles(db, { where: inArray(articles.id, ids), limit: ids.length }),
    db.select({ articleId: sectionReads.articleId, key: sectionReads.sectionKey }).from(sectionReads).where(and(eq(sectionReads.userId, userId), inArray(sectionReads.articleId, ids))),
  ]);
  const read = Map.groupBy(reads, (row) => row.articleId);
  const found = new Map(items.map((article) => [article.id, { article, progress: progressOf(article, new Set(read.get(article.id)?.map((row) => row.key))) }]));
  const pick = (rows: { id: string }[]) => rows.flatMap(({ id }) => found.get(id) ?? []);
  const opened = pick(started).filter(({ progress }) => progress.done > 0);
  return { reading: opened.filter(({ progress }) => progress.next), finished: opened.filter(({ progress }) => !progress.next), saved: pick(saved) };
}

/** Up to three articles to read after this one: the same topic first, then the same author, then the newest. */
export async function readNext(article: PublicArticle, userId?: string) {
  const db = database();
  const order = [sql`${topics.slug} = ${article.topicSlug} desc`, sql`${authorProfiles.handle} = ${article.handle} desc`, desc(articles.firstPublishedAt)];
  const [items, finished] = await Promise.all([
    findArticles(db, { where: ne(articles.id, article.id), order, limit: 15 }),
    userId ? loadLibrary(userId).then((library) => new Set(library.finished.map((item) => item.article.id))) : new Set<string>(),
  ]);
  return items.filter((item) => !finished.has(item.id)).slice(0, 3);
}

export type LibraryItem = Awaited<ReturnType<typeof loadLibrary>>["saved"][number];
