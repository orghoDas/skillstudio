import type { Metadata } from "next";
import { parseFilters, type SearchParams } from "@/articles/filters";
import { listArticles, publicTopics } from "@/articles/public";
import { ArticleList } from "@/components/article-list";
import { Filters } from "@/components/filters";
import { Search } from "@/components/search";

export const metadata: Metadata = { title: "Articles", description: "Every SkillStudio article, by topic. Free to read.", alternates: { canonical: "/articles" } };

export default async function Articles({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const filters = parseFilters(await searchParams);
  const [list, topics] = await Promise.all([listArticles(filters), publicTopics()]);
  return (
    <div className="shell list-page">
      <h1>Articles</h1>
      <Search initial={filters.query} />
      <Filters filters={filters} topics={topics} />
      <ArticleList list={list} filters={filters} />
    </div>
  );
}
