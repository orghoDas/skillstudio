import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { parseFilters, type SearchParams } from "@/articles/filters";
import { getTopic, listArticles } from "@/articles/public";
import { ArticleList } from "@/components/article-list";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<SearchParams> };
const load = cache(getTopic);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const topic = await load((await params).slug);
  return topic ? { title: topic.name, description: `Articles about ${topic.name} on SkillStudio. Free to read.`, alternates: { canonical: `/topics/${topic.slug}` } } : { title: "Page unavailable" };
}

export default async function TopicPage({ params, searchParams }: Props) {
  const topic = await load((await params).slug) ?? notFound();
  const filters = { ...parseFilters({ page: (await searchParams).page }), topic: topic.slug };
  const list = await listArticles(filters);
  // A retired topic is only worth a page while it has articles.
  if (!list.total && !topic.active) notFound();
  return (
    <div className="shell catalog-page">
      <h1>{topic.name}</h1>
      <ArticleList list={list} filters={filters} base={`/topics/${topic.slug}`} />
    </div>
  );
}
