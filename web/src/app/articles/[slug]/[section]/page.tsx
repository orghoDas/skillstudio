import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { readSection } from "@/articles/public";
import { renderArticle } from "@/content/article-content";
import { database } from "@/db/client";

type Props = { params: Promise<{ slug: string; section: string }> };

const load = cache(readSection);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, section } = await params;
  const found = await load(slug, section);
  return found ? { title: `${found.section.title} · ${found.article.title}` } : { title: "Page unavailable" };
}

export default async function SectionPage({ params }: Props) {
  const { slug, section } = await params;
  const found = await load(slug, section) ?? notFound();
  const { content } = await renderArticle(database(), found.article.id, found.section.body);
  return (
    <article className="shell article-page">
      <p className="article-title">{found.article.title}</p>
      <h1>{found.section.title}</h1>
      <div className="lesson-body article-body">{content}</div>
    </article>
  );
}
