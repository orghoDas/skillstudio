import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Check } from "lucide-react";
import { progressOf, readNext } from "@/articles/library";
import { sectionBody } from "@/articles/public";
import { plural, readingMinutes } from "@/articles/text";
import { withNext } from "@/auth/paths";
import { ArticleMap, describeMap } from "@/components/article-map";
import { ArticleSource } from "@/components/article-source";
import { PageContents } from "@/components/page-contents";
import { ReadNext } from "@/components/read-next";
import { NextSectionForm, SaveForm } from "@/components/reader-forms";
import { ReadingStatus } from "@/components/status";
import { StructuredData } from "@/components/structured-data";
import { renderArticle } from "@/content/article-content";
import { database } from "@/db/client";
import { loadArticle, loadReader } from "./load";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const article = await loadArticle((await params).slug);
  return article ? { title: article.title, description: article.summary, authors: [{ name: article.author }], alternates: { canonical: `/articles/${article.slug}` } } : { title: "Page unavailable" };
}

export default async function ArticlePage({ params }: Props) {
  const article = await loadArticle((await params).slug) ?? notFound();
  const here = `/articles/${article.slug}`;
  const [only] = article.sections.length === 1 ? article.sections : [];
  const [reader, text] = await Promise.all([loadReader(article.id), only && sectionBody(article.versionId, only.slug).then((body) => renderArticle(database(), article.id, body))]);
  const progress = progressOf(article, reader?.read ?? new Set());
  const start = progress.next ?? article.sections[0];
  const finished = progress.done > 0 && !progress.next;
  const next = (finished || only) && <ReadNext articles={await readNext(article, reader?.userId)} finished={finished} />;

  return (
    <div className="article-page">
      <StructuredData data={{
        "@type": "TechArticle", headline: article.title, description: article.summary, wordCount: article.words, articleSection: article.topic, isAccessibleForFree: true, inLanguage: "en",
        datePublished: article.published, dateModified: article.updated, author: { "@type": "Person", name: article.author, url: new URL(`/authors/${article.handle}`, process.env.BETTER_AUTH_URL) },
      }} />
      <div className="listing"><ArticleSource article={article} heading="h1" /></div>
      <aside className="article-panel" aria-label="About this article">
        <div>
          <ArticleMap sections={article.sections} read={progress.done ? progress.read : undefined} />
          <p>{progress.done ? <>{progress.done} of {plural(article.sections.length, "section")} read, filled in here.</> : describeMap(article.sections)}</p>
        </div>
        {!only && start && <Link className="primary-button" href={`${here}/${start.slug}`}>{!progress.done ? "Start reading" : progress.next ? "Continue reading" : "Read again"} <ArrowRight size={16} aria-hidden /></Link>}
        {reader ? <SaveForm slug={article.slug} title={article.title} saved={reader.saved} /> : <Link className="secondary-button" href={withNext("/sign-in", here)}>Sign in to save</Link>}
        {text && <PageContents headings={text.headings} />}
      </aside>
      <div className="article-details">
        {!only && finished && next}
        {text ? (
          <>
            <div className="prose article-body">{text.content}</div>
            {reader && only && !finished && <div className="section-actions"><NextSectionForm slug={article.slug} section={only.slug} /></div>}
            {(finished || !reader) && next}
            <ReadingStatus words={article.words} after={0} />
          </>
        ) : (
          <section className="detail-section" aria-labelledby="sections">
            <h2 id="sections">Sections</h2>
            <ol className="contents-list">{article.sections.map((section) => (
              <li key={section.key}>
                <Link href={`${here}/${section.slug}`}>{section.title}</Link>
                <span>{progress.read.has(section.key) && <><Check size={15} aria-hidden /> Read · </>}{readingMinutes(section.wordCount)} min</span>
              </li>
            ))}</ol>
          </section>
        )}
        <p className="report-link"><Link className="quiet-link" href={`/report/${article.slug}`}>Report this article</Link></p>
      </div>
    </div>
  );
}
