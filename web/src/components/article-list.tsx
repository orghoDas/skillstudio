import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { listHref, type ArticleFilters } from "@/articles/filters";
import type { listArticles } from "@/articles/public";
import { plural } from "@/articles/text";
import { ArticleRow } from "./article-row";

/** One page of articles, with links to the rest. */
export function ArticleList({ list: { items, matches, total, page, pageCount }, filters, base }: { list: Awaited<ReturnType<typeof listArticles>>; filters: ArticleFilters; base?: string }) {
  return (
    <section aria-labelledby="results-heading" className="results">
      <h2 id="results-heading">{plural(total, "article")}{filters.query && <> matching “{filters.query}”</>}</h2>
      {items.length ? <div className="article-list">{items.map((article) => <ArticleRow key={article.id} article={article} match={matches.get(article.versionId)} without={base ? "topic" : undefined} updated={filters.sort === "updated"} />)}</div>
        : filters.query || filters.topic && !base ? <div className="empty"><p>Try fewer words, or another topic.</p><Link href="/articles" className="text-link">Show all articles <ArrowRight size={16} aria-hidden /></Link></div>
        : <div className="empty"><p>Nothing here yet. You could write the first one.</p><Link href="/write" className="text-link">Start writing <ArrowRight size={16} aria-hidden /></Link></div>}
      {pageCount > 1 && (
        <nav aria-label="Pages of articles" className="pagination">
          {page > 1 && <Link href={listHref(filters, { page: page - 1 }, base)}><ArrowLeft size={16} aria-hidden /> Previous</Link>}
          <span>Page {page} of {pageCount}</span>
          {page < pageCount && <Link href={listHref(filters, { page: page + 1 }, base)}>Next <ArrowRight size={16} aria-hidden /></Link>}
        </nav>
      )}
    </section>
  );
}
