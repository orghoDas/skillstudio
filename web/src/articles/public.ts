import "server-only";

import { and, asc, count, desc, eq, exists, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { database, type Database } from "@/db/client";
import { articles, articleSections, articleVersions, authorProfiles, topics } from "@/db/schema";
import type { ArticleFilters } from "./filters";

// Everything guests can read. Each query starts from the published version of a
// published article, so drafts, reviews and removed articles are never found.

type Reader = Pick<Database, "select">;
const pageSize = 10;
const validSlug = (slug: string) => /^[a-z0-9-]{1,120}$/.test(slug);

const isPublic = eq(articles.status, "published");
const publishedVersion = eq(articleVersions.id, articles.publishedVersionId);

const fields = {
  id: articles.id, slug: articles.slug, versionId: articleVersions.id, title: articleVersions.title, summary: articleVersions.summary,
  topic: topics.name, topicSlug: topics.slug, author: authorProfiles.publicName, handle: authorProfiles.handle,
  published: sql<Date>`${articles.firstPublishedAt}`.mapWith(articles.firstPublishedAt), updated: sql<Date>`${articles.lastPublishedAt}`.mapWith(articles.lastPublishedAt),
};

const from = (db: Reader) => db.select(fields).from(articles).innerJoin(articleVersions, publishedVersion)
  .innerJoin(topics, eq(topics.id, articleVersions.topicId)).innerJoin(authorProfiles, eq(authorProfiles.userId, articles.authorId)).$dynamic();

/** Published articles with their outlines, which is all a list or a map needs. */
export async function findArticles(db: Reader, { where, order = [desc(articles.firstPublishedAt)], limit = pageSize, offset = 0 }: { where?: SQL; order?: SQL[]; limit?: number; offset?: number }) {
  const rows = await from(db).where(and(isPublic, where)).orderBy(...order, asc(articles.id)).limit(limit).offset(offset);
  const sections = rows.length ? await db.select({
    versionId: articleSections.versionId, key: articleSections.key, slug: articleSections.slug, title: articleSections.title,
    wordCount: articleSections.wordCount, codeCount: articleSections.codeCount, diagramCount: articleSections.diagramCount,
  }).from(articleSections).where(inArray(articleSections.versionId, rows.map((row) => row.versionId))).orderBy(asc(articleSections.position)) : [];
  const outlines = Map.groupBy(sections, (section) => section.versionId);
  return rows.map((row) => {
    const outline = outlines.get(row.versionId) ?? [];
    return { ...row, sections: outline, words: outline.reduce((sum, section) => sum + section.wordCount, 0) };
  });
}

export type PublicArticle = Awaited<ReturnType<typeof findArticles>>[number];

const contains = (query: string) => `%${query.replace(/[\\%_]/g, "\\$&")}%`;
/** Surrounds a found word in an excerpt. Text can’t contain it. */
const mark = "\u0001";

function matching({ query, topic }: ArticleFilters) {
  const pattern = contains(query);
  return and(
    isPublic,
    topic ? eq(topics.slug, topic) : undefined,
    // The index finds words in any form. The rest finds parts of names.
    query ? or(sql`${articles.search} @@ websearch_to_tsquery('english', ${query})`, ilike(articleVersions.title, pattern), ilike(topics.name, pattern), ilike(authorProfiles.publicName, pattern)) : undefined,
  );
}

/** The section where a search found its words. Every second part of the excerpt is a word it found. */
export type Match = { title: string; slug: string; excerpt: string[] };

// Written for PostgreSQL. Code blocks and Markdown marks would only be noise in an excerpt.
const codeBlocks = "```.*?(```|$)";
const markdownMarks = String.raw`\]\([^)]*\)|[#*|>\[\]\x60]|---+`;

async function findMatches(db: Pick<Database, "execute">, items: PublicArticle[], query: string) {
  if (!items.length) return new Map<string, Match>();
  const words = sql`websearch_to_tsquery('english', ${query})`;
  const title = sql`to_tsvector('english', ${articleSections.title})`;
  const rows = await db.execute<{ version_id: string; title: string; slug: string; excerpt: string }>(sql`
    select version_id, title, slug, ts_headline('english', plain, ${words}, ${`StartSel=${mark}, StopSel=${mark}, MinWords=12, MaxWords=26`}) as excerpt
    from (
      select distinct on (${articleSections.versionId}) ${articleSections.versionId}, ${articleSections.title}, ${articleSections.slug},
        regexp_replace(regexp_replace(${articleSections.body}, ${codeBlocks}, ' ', 'g'), ${markdownMarks}, ' ', 'g') as plain
      from ${articleSections} where ${inArray(articleSections.versionId, items.map((item) => item.versionId))} and (${title} || to_tsvector('english', ${articleSections.body})) @@ ${words}
      order by ${articleSections.versionId}, ${title} @@ ${words} desc, ${articleSections.position}
    ) found`);
  return new Map(rows.map((row) => [row.version_id, { title: row.title, slug: row.slug, excerpt: row.excerpt.replace(/\s+/g, " ").trim().replace(/([^.!?])$/, "$1…").split(mark) }]));
}

/** The best few articles and authors for a search typed into the go-to box. */
export async function quickFind(query: string) {
  const filters: ArticleFilters = { query, topic: "", sort: "", page: 1 };
  const db = database();
  const [{ items, matches }, authors] = await Promise.all([
    listArticles(filters),
    db.selectDistinct({ handle: authorProfiles.handle, name: authorProfiles.publicName }).from(authorProfiles).innerJoin(articles, eq(articles.authorId, authorProfiles.userId))
      .where(and(isPublic, ilike(authorProfiles.publicName, contains(query)))).orderBy(asc(authorProfiles.publicName)).limit(3),
  ]);
  return {
    articles: items.slice(0, 6).map((article) => {
      const match = matches.get(article.versionId);
      return { slug: article.slug, title: article.title, topic: article.topic, section: match && article.sections.length > 1 ? { slug: match.slug, title: match.title } : undefined };
    }),
    authors,
  };
}

export async function listArticles(filters: ArticleFilters) {
  return database().transaction(async (tx) => {
    const where = matching(filters);
    const [{ total }] = await tx.select({ total: count() }).from(articles).innerJoin(articleVersions, publishedVersion)
      .innerJoin(topics, eq(topics.id, articleVersions.topicId)).innerJoin(authorProfiles, eq(authorProfiles.userId, articles.authorId)).where(where);
    const pageCount = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(filters.page, pageCount);
    const newest = desc(articles.firstPublishedAt);
    const order = filters.sort === "updated" ? [desc(articles.lastPublishedAt)]
      : filters.query ? [sql`coalesce(ts_rank(${articles.search}, websearch_to_tsquery('english', ${filters.query})), 0) desc`, newest] : [newest];
    const items = await findArticles(tx, { where, order, offset: (page - 1) * pageSize });
    return { items, matches: filters.query ? await findMatches(tx, items, filters.query) : new Map<string, Match>(), total, page, pageCount };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}

/** Topics that have something to read, in the order staff gave them. */
export async function publicTopics() {
  const db = database();
  return db.select({ slug: topics.slug, name: topics.name }).from(topics).where(exists(
    db.select({ id: articles.id }).from(articles).innerJoin(articleVersions, publishedVersion).where(and(isPublic, eq(articleVersions.topicId, topics.id))),
  )).orderBy(asc(topics.position), asc(topics.name));
}

export async function getTopic(slug: string) {
  if (!validSlug(slug)) return null;
  const [topic] = await database().select({ slug: topics.slug, name: topics.name, active: topics.active }).from(topics).where(eq(topics.slug, slug));
  return topic ?? null;
}

export async function getArticle(slug: string) {
  return validSlug(slug) ? (await findArticles(database(), { where: eq(articles.slug, slug), limit: 1 }))[0] ?? null : null;
}

export async function sectionBody(versionId: string, slug: string) {
  const [section] = await database().select({ body: articleSections.body }).from(articleSections).where(and(eq(articleSections.versionId, versionId), eq(articleSections.slug, slug)));
  return section?.body ?? "";
}

/** Where a section lives now, given an address it had in an earlier published version. */
export async function movedSection(article: PublicArticle, slug: string) {
  if (!validSlug(slug)) return null;
  const old = await database().select({ key: articleSections.key }).from(articleSections).innerJoin(articleVersions, eq(articleVersions.id, articleSections.versionId))
    .where(and(eq(articleVersions.articleId, article.id), eq(articleVersions.state, "published"), eq(articleSections.slug, slug))).orderBy(desc(articleVersions.number));
  for (const { key } of old) {
    const current = article.sections.find((section) => section.key === key);
    if (current) return current.slug;
  }
  return null;
}

/** An author's page. It exists only once they have something published. */
export async function getAuthor(handle: string) {
  if (!validSlug(handle)) return null;
  const db = database();
  const [author] = await db.select({ userId: authorProfiles.userId, handle: authorProfiles.handle, name: authorProfiles.publicName, bio: authorProfiles.bio, website: authorProfiles.website })
    .from(authorProfiles).where(eq(authorProfiles.handle, handle));
  if (!author) return null;
  const { userId, ...details } = author;
  const items = await findArticles(db, { where: eq(articles.authorId, userId), limit: 200 });
  return items.length ? { ...details, articles: items } : null;
}

const treeLimit = 40;

/** The newest articles by topic, for the file tree beside every page. */
export async function articleTree() {
  const rows = await database().select({ slug: articles.slug, title: articleVersions.title, topic: topics.name, topicSlug: topics.slug, position: topics.position, total: sql<number>`count(*) over ()`.mapWith(Number) })
    .from(articles).innerJoin(articleVersions, publishedVersion).innerJoin(topics, eq(topics.id, articleVersions.topicId))
    .where(isPublic).orderBy(desc(articles.firstPublishedAt), asc(articles.id)).limit(treeLimit);
  return {
    total: rows[0]?.total ?? 0,
    topics: [...Map.groupBy(rows, (row) => row.topicSlug).values()].sort(([a], [b]) => a.position - b.position)
      .map((items) => ({ slug: items[0].topicSlug, name: items[0].topic, articles: items.map(({ slug, title }) => ({ slug, title })) })),
  };
}

export type ArticleTree = Awaited<ReturnType<typeof articleTree>>;

/** Every public address of the article side, for search engines. */
export async function publicAddresses() {
  const db = database();
  const [items, sections, authors, listed] = await Promise.all([
    db.select({ slug: articles.slug, updated: articles.lastPublishedAt }).from(articles).where(isPublic).orderBy(desc(articles.lastPublishedAt)).limit(10_000),
    // An article with one section shows it on its own page.
    db.select({ article: articles.slug, slug: articleSections.slug, updated: articles.lastPublishedAt, count: sql<number>`count(*) over (partition by ${articles.id})`.mapWith(Number) })
      .from(articles).innerJoin(articleSections, eq(articleSections.versionId, articles.publishedVersionId)).where(isPublic).orderBy(desc(articles.lastPublishedAt)).limit(30_000),
    db.selectDistinct({ handle: authorProfiles.handle }).from(authorProfiles).innerJoin(articles, eq(articles.authorId, authorProfiles.userId)).where(isPublic).limit(5_000),
    publicTopics(),
  ]);
  return [
    ...items.map(({ slug, updated }) => ({ path: `/articles/${slug}`, updated })),
    ...sections.filter((section) => section.count > 1).map(({ article, slug, updated }) => ({ path: `/articles/${article}/${slug}`, updated })),
    ...authors.map(({ handle }) => ({ path: `/authors/${handle}`, updated: null })),
    ...listed.map(({ slug }) => ({ path: `/topics/${slug}`, updated: null })),
  ];
}
