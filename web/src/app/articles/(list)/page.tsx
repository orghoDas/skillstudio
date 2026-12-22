import type { Metadata } from "next";
import Link from "next/link";
import { listHref, parseFilters, type SearchParams } from "@/articles/filters";
import { listArticles, publicTopics } from "@/articles/public";
import { ArticleList } from "@/components/article-list";
import { Select } from "@/components/form";
import { Search } from "@/components/search";

export const metadata: Metadata = { title: "Articles", description: "Every SkillStudio article, by topic. Free to read.", alternates: { canonical: "/articles" } };

export default async function Articles({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const filters = parseFilters(await searchParams);
  const [list, topics] = await Promise.all([listArticles(filters), publicTopics()]);
  return (
    <div className="shell catalog-page">
      <h1>Articles</h1>
      <Search initial={filters.query} />
      <div className="filters">
        <form action="/articles" key={listHref(filters)} aria-label="Filters">
          {filters.query && <input type="hidden" name="q" value={filters.query} />}
          <Select label="Topic" name="topic" defaultValue={filters.topic} options={[["", "All topics"], ...topics.map((topic) => [topic.slug, topic.name] as const)]} />
          <Select label="Sort by" name="sort" defaultValue={filters.sort} options={[["", filters.query ? "Best match" : "Newest"], ["updated", "Recently updated"]]} />
          <button type="submit" className="secondary-button">Apply</button>
          {(filters.topic || filters.sort) && <Link className="text-link" href={listHref(filters, { topic: "", sort: "", page: 1 })}>Reset</Link>}
        </form>
      </div>
      <ArticleList list={list} filters={filters} />
    </div>
  );
}
