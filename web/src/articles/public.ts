import "server-only";

import { and, asc, eq } from "drizzle-orm";
import { database } from "@/db/client";
import { articles, articleSections, articleVersions, authorProfiles } from "@/db/schema";

const validSlug = (slug: string) => /^[a-z0-9-]{1,120}$/.test(slug);

/** A published section with its article's outline, or null. Drafts and removed articles are never found. */
export async function readSection(slug: string, section: string) {
  if (!validSlug(slug) || !validSlug(section)) return null;
  const db = database();
  const [article] = await db.select({
    id: articles.id, slug: articles.slug, versionId: articleVersions.id, title: articleVersions.title, author: authorProfiles.publicName, handle: authorProfiles.handle,
  }).from(articles).innerJoin(articleVersions, eq(articleVersions.id, articles.publishedVersionId)).innerJoin(authorProfiles, eq(authorProfiles.userId, articles.authorId))
    .where(and(eq(articles.slug, slug), eq(articles.status, "published")));
  if (!article) return null;
  const sections = await db.select({ slug: articleSections.slug, title: articleSections.title, wordCount: articleSections.wordCount })
    .from(articleSections).where(eq(articleSections.versionId, article.versionId)).orderBy(asc(articleSections.position));
  const [current] = await db.select({ title: articleSections.title, body: articleSections.body }).from(articleSections)
    .where(and(eq(articleSections.versionId, article.versionId), eq(articleSections.slug, section)));
  return current ? { article, sections, section: current } : null;
}
