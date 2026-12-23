import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { cache } from "react";
import { ArrowLeft, ArrowRight, Check, FileText, ListTree, X } from "lucide-react";
import { readNext } from "@/articles/library";
import { movedSection, sectionBody } from "@/articles/public";
import { readingMinutes } from "@/articles/text";
import { CloseOnFollow } from "@/components/close-on-follow";
import { FoldedContents, PageContents } from "@/components/page-contents";
import { ReadNext } from "@/components/read-next";
import { NextSectionForm } from "@/components/reader-forms";
import { ReadingStatus } from "@/components/status";
import { renderArticle } from "@/content/article-content";
import { database } from "@/db/client";
import { loadArticle, loadReader } from "../load";

type Props = { params: Promise<{ slug: string; section: string }> };

const load = cache(async (slug: string, sectionSlug: string) => {
  const article = await loadArticle(slug) ?? notFound();
  const index = article.sections.findIndex((section) => section.slug === sectionSlug);
  if (index < 0) {
    const moved = await movedSection(article, sectionSlug);
    if (moved) permanentRedirect(`/articles/${slug}/${moved}`);
    notFound();
  }
  // Not permanent, because an update can add a second section.
  if (article.sections.length === 1) redirect(`/articles/${slug}`);
  return { article, index, section: article.sections[index] };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, section: name } = await params;
  const { article, section } = await load(slug, name);
  return { title: `${section.title} · ${article.title}`, description: article.summary, authors: [{ name: article.author }], alternates: { canonical: `/articles/${slug}/${section.slug}` } };
}

export default async function SectionPage({ params }: Props) {
  const { slug, section: name } = await params;
  const { article, index, section } = await load(slug, name);
  const [reader, { content, headings }] = await Promise.all([loadReader(article.id), sectionBody(article.versionId, section.slug).then((body) => renderArticle(database(), article.id, body))]);
  const [previous, next] = [article.sections[index - 1], article.sections[index + 1]];
  const here = `/articles/${slug}`;

  return (
    <div className="section-layout reading-layout" data-tab={article.title}>
      <CloseOnFollow id="outline" className="sheet section-outline tree" label="Sections">
        <a className="skip-link" href="#text">Skip the section list</a>
        <div className="outline-title"><h2><Link href={here}>{article.title}</Link></h2><button type="button" className="icon-button sheet-button" popoverTarget="outline" popoverTargetAction="hide" aria-label="Close sections"><X size={18} aria-hidden /></button></div>
        <ol>{article.sections.map((item) => {
          const read = reader?.read.has(item.key);
          const Icon = read ? Check : FileText;
          return <li key={item.key}><Link href={`${here}/${item.slug}`} aria-current={item === section ? "page" : undefined}><Icon size={15} aria-hidden /><span>{item.title}<small>{readingMinutes(item.wordCount)} min{read && ", read"}</small></span></Link></li>;
        })}</ol>
      </CloseOnFollow>
      <div className="section-main" id="text" tabIndex={-1}>
        <div className="section-top">
          <Link href={here} className="text-link"><ArrowLeft size={17} aria-hidden /> <span>{article.title}</span></Link>
          <span className="section-place" aria-hidden>{index + 1} of {article.sections.length}</span>
          <button type="button" className="secondary-button sheet-button" popoverTarget="outline"><ListTree size={16} aria-hidden /> Sections</button>
        </div>
        <article>
          <h1>{section.title}</h1>
          <p className="section-meta"><Link className="inline-link" href={`/authors/${article.handle}`}>{article.author}</Link> · Section {index + 1} of {article.sections.length} · {readingMinutes(section.wordCount)} min</p>
          <FoldedContents headings={headings} />
          <div className="prose article-body">{content}</div>
        </article>
        <div className="section-actions">
          {previous && <Link className="secondary-button" href={`${here}/${previous.slug}`}><ArrowLeft size={16} aria-hidden /> Previous<span className="visually-hidden">: {previous.title}</span></Link>}
          {reader ? <NextSectionForm slug={slug} section={section.slug} next={next?.title} />
            : next ? <Link className="primary-button" href={`${here}/${next.slug}`}>Next: {next.title} <ArrowRight size={16} aria-hidden /></Link>
            : <Link className="secondary-button" href={here}>Back to the article</Link>}
        </div>
        {!reader && !next && <ReadNext articles={await readNext(article)} />}
        <p><Link className="quiet-link" href={`/report/${slug}`}>Report this article</Link></p>
      </div>
      <PageContents headings={headings} />
      <ReadingStatus place={`Section ${index + 1} of ${article.sections.length}`} words={section.wordCount} after={article.sections.slice(index + 1).reduce((sum, item) => sum + item.wordCount, 0)} />
    </div>
  );
}
