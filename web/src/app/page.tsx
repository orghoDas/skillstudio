import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { loadLibrary } from "@/articles/library";
import { findArticles } from "@/articles/public";
import { plural, readingMinutes } from "@/articles/text";
import { currentUser } from "@/auth/session";
import { ArticleMap } from "@/components/article-map";
import { ArticleRow } from "@/components/article-row";
import { ArticleSource } from "@/components/article-source";
import { Search } from "@/components/search";
import { database } from "@/db/client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { alternates: { canonical: "/", types: { "application/rss+xml": "/feed.xml" } } };

/** The article a signed-in reader last had open, and the ones they've finished. The home page still loads without them. */
async function history() {
  const user = await currentUser();
  if (!user) return {};
  const { reading, finished } = await loadLibrary(user.id);
  return { current: reading[0], finished: new Set(finished.map((item) => item.article.id)) };
}

export default async function Home() {
  const [items, { current, finished }] = await Promise.all([
    findArticles(database(), { limit: 8 }),
    history().catch((error: unknown): Awaited<ReturnType<typeof history>> => {
      console.error("Reading history failed:", error instanceof Error ? error.message : "unknown error");
      return {};
    }),
  ]);
  // A recent article with a few sections and a diagram shows best what an article can be.
  const unread = items.filter((article) => !finished?.has(article.id));
  const featured = unread.find((article) => article.sections.length > 2 && article.sections.some((section) => section.diagramCount)) ?? unread[0];
  const listed = items.filter((article) => article !== (current ? undefined : featured) && article.id !== current?.article.id);

  return (
    <div className="home">
      <div className="listing">
        {current?.progress.next ? (
          <section className="hero hero--returning">
            <h1 className="line">Deep dives, one section at a time.</h1>
            <section className="continue" aria-labelledby="continue-title">
              <ArticleMap sections={current.article.sections} read={current.progress.read} />
              <div>
                <h2 id="continue-title">{current.article.title}</h2>
                <p>{current.progress.done} of {plural(current.article.sections.length, "section")} read. Next: {current.progress.next.title}, {readingMinutes(current.progress.next.wordCount)} min.</p>
                <Link className="primary-button" href={`/articles/${current.article.slug}/${current.progress.next.slug}`}>Continue reading <ArrowRight size={17} aria-hidden /></Link>
              </div>
            </section>
            <Search />
          </section>
        ) : (
          <>
            <section className="hero">
              <h1 className="line">Deep dives,<br />one section<br />at a time.<span className="cursor" aria-hidden /></h1>
              <p className="line">Articles by developers and researchers, with the diagrams and code to follow along. Free to read, open to write.</p>
              <div className="line"><Search /></div>
            </section>
            {featured && <ArticleSource article={featured} linked />}
          </>
        )}
        <section className="home-list" aria-labelledby="newest-title">
          <div className="section-header">
            <h2 id="newest-title">Newest articles</h2>
            <Link href="/articles" className="text-link">All articles <ArrowRight size={18} aria-hidden /></Link>
          </div>
          {listed.length > 0 ? <div className="article-list">{listed.slice(0, 5).map((article) => <ArticleRow key={article.id} article={article} />)}</div>
            : !items.length && <div className="empty"><p>Nothing is published yet. You could write the first one.</p><Link href="/write" className="text-link">Start writing <ArrowRight size={16} aria-hidden /></Link></div>}
        </section>
      </div>
      <div className="minimap" aria-hidden><p>Newest articles, mapped</p>{items.map((article) => <ArticleMap key={article.id} sections={article.sections} />)}</div>
    </div>
  );
}
