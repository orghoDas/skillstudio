"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useOptimistic } from "react";
import { listHref, type ArticleFilters } from "@/articles/filters";
import { Select } from "./form";

/** Narrows the list as soon as something is chosen. Without JavaScript, it's a form with a button. */
export function Filters({ filters, topics }: { filters: ArticleFilters; topics: { slug: string; name: string }[] }) {
  const router = useRouter();
  const [shown, show] = useOptimistic(filters);
  const choose = (change: Partial<ArticleFilters>) => startTransition(() => {
    show({ ...shown, ...change });
    router.push(listHref(shown, { ...change, page: 1 }), { scroll: false });
  });
  return (
    <form action="/articles" className="filters" aria-label="Filters">
      {filters.query && <input type="hidden" name="q" value={filters.query} />}
      <Select label="Topic" name="topic" value={shown.topic} onChange={(event) => choose({ topic: event.target.value })} options={[["", "All topics"], ...topics.map((topic) => [topic.slug, topic.name] as const)]} />
      <Select label="Sort by" name="sort" value={shown.sort} onChange={(event) => choose({ sort: event.target.value === "updated" ? "updated" : "" })} options={[["", filters.query ? "Best match" : "Newest"], ["updated", "Recently updated"]]} />
      <noscript><button type="submit" className="secondary-button">Apply</button></noscript>
      {(filters.topic || filters.sort) && <Link className="text-link" href={listHref(filters, { topic: "", sort: "", page: 1 })}>Reset</Link>}
    </form>
  );
}
