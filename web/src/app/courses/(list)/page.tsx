import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, SlidersHorizontal, X } from "lucide-react";
import { catalogHref, levelLabels, parseFilters, type SearchParams } from "@/catalog/filters";
import { listCatalog } from "@/catalog/public-catalog";
import { CourseRow } from "@/components/course-card";
import { Select } from "@/components/form";
import { Search } from "@/components/search";

export const metadata: Metadata = { title: "Course catalog", description: "Every SkillStudio course is free and reviewed before it’s published." };
export const dynamic = "force-dynamic";

export default async function Catalog({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const filters = parseFilters(await searchParams);
  const { items, topics, total, page, pageCount } = await listCatalog(filters);
  const active = [filters.category, filters.level, filters.sort].filter(Boolean).length;

  return (
    <div className="shell catalog-page">
      <h1>Course catalog</h1>
      <Search kind="courses" initial={filters.query} />
      <button type="button" className="secondary-button sheet-button" popoverTarget="filters"><SlidersHorizontal size={16} aria-hidden /> Filters{active > 0 && ` (${active} on)`}</button>
      <aside id="filters" popover="auto" className="filters sheet" aria-label="Course filters">
        <div className="sheet-heading">
          <h2>Filters</h2>
          <button type="button" className="icon-button" popoverTarget="filters" popoverTargetAction="hide" aria-label="Close filters"><X size={18} aria-hidden /></button>
        </div>
        <form action="/courses" key={catalogHref(filters)}>
          {filters.query && <input type="hidden" name="q" value={filters.query} />}
          <Select label="Topic" name="category" defaultValue={filters.category} options={[["", "All topics"], ...topics.map((topic) => [topic.slug, topic.name] as const)]} />
          <Select label="Level" name="level" defaultValue={filters.level} options={[["", "All levels"], ...Object.entries(levelLabels)]} />
          <Select label="Sort by" name="sort" defaultValue={filters.sort} options={[["", "Newest"], ["shortest", "Shortest first"]]} />
          <button type="submit" className="secondary-button">Apply filters</button>
          {active > 0 && <Link className="text-link" href={catalogHref(parseFilters({ q: filters.query }))}>Reset filters</Link>}
        </form>
      </aside>
      <section aria-labelledby="results-heading" className="results">
        <h2 id="results-heading">{total} {total === 1 ? "course" : "courses"}{filters.query && <> matching “{filters.query}”</>}</h2>
        {items.length ? (
          <div className="course-list">{items.map((course) => <CourseRow key={course.slug} course={course} />)}</div>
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
  );
}
