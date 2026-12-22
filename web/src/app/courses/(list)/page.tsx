import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, SlidersHorizontal } from "lucide-react";
import { catalogHref, levelLabels, parseFilters, type SearchParams } from "@/catalog/filters";
import { listCatalog } from "@/catalog/public-catalog";
import { CourseCard } from "@/components/course-card";
import { Search } from "@/components/search";

export const metadata: Metadata = { title: "Course catalog" };
export const dynamic = "force-dynamic";

export default async function Catalog({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const filters = parseFilters(await searchParams);
  const { items, topics, total, page, pageCount } = await listCatalog(filters);

  return (
    <div className="shell catalog-page">
      <header className="page-header">
        <h1>Course catalog</h1>
        <Search initial={filters.query} />
      </header>
      <div className="catalog-layout">
        <button type="button" className="secondary-button sheet-button" popoverTarget="filters"><SlidersHorizontal size={16} aria-hidden /> Filters</button>
        <aside id="filters" popover="auto" className="filters sheet" aria-label="Course filters">
          <div className="filter-heading sheet-heading">
            <h2>Filters</h2>
            <Link href={catalogHref(parseFilters({ q: filters.query }))}>Reset filters</Link>
            <button type="button" className="text-button sheet-button" popoverTarget="filters" popoverTargetAction="hide">Close</button>
          </div>
          <form action="/courses" key={catalogHref(filters)}>
            {filters.query && <input type="hidden" name="q" value={filters.query} />}
            <div className="filter-control">
              <label htmlFor="filter-category">Topic</label>
              <select id="filter-category" name="category" defaultValue={filters.category}>
                <option value="">All topics</option>
                {topics.map((topic) => <option key={topic.slug} value={topic.slug}>{topic.name}</option>)}
              </select>
            </div>
            <div className="filter-control">
              <label htmlFor="filter-level">Level</label>
              <select id="filter-level" name="level" defaultValue={filters.level}>
                <option value="">All levels</option>
                {Object.entries(levelLabels).map(([level, label]) => <option key={level} value={level}>{label}</option>)}
              </select>
            </div>
            <div className="filter-control">
              <label htmlFor="filter-sort">Sort by</label>
              <select id="filter-sort" name="sort" defaultValue={filters.sort}>
                <option value="">Newest</option>
                <option value="shortest">Shortest first</option>
              </select>
            </div>
            <button type="submit" className="secondary-button">Apply filters</button>
          </form>
        </aside>
        <section aria-labelledby="results-heading" className="results">
          <h2 id="results-heading">{total} {total === 1 ? "course" : "courses"}{filters.query && <> matching “{filters.query}”</>}</h2>
          {items.length ? (
            <div className="course-grid course-grid--results">{items.map((course) => <CourseCard key={course.slug} course={course} />)}</div>
          ) : !topics.length ? <p className="empty">Courses will appear here when they’re published.</p> : (
            <div className="empty"><p>Try a different search or clear your filters.</p><Link href="/courses" className="text-link">Show all courses <ArrowRight size={16} aria-hidden /></Link></div>
          )}
          {pageCount > 1 && (
            <nav aria-label="Catalog pages" className="pagination">
              {page > 1 && <Link href={catalogHref(filters, { page: page - 1 })}><ArrowLeft size={16} aria-hidden /> Previous</Link>}
              <span>Page {page} of {pageCount}</span>
              {page < pageCount && <Link href={catalogHref(filters, { page: page + 1 })}>Next <ArrowRight size={16} aria-hidden /></Link>}
            </nav>
          )}
        </section>
      </div>
    </div>
  );
}
