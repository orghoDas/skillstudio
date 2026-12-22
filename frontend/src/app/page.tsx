import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { listCatalog } from "@/catalog/public-catalog";
import { parseFilters } from "@/catalog/filters";
import { Search } from "@/components/search";
import { CourseCard } from "@/components/course-card";

export const dynamic = "force-dynamic";

export default async function Home() {
  const { items } = await listCatalog(parseFilters({}));

  return (
    <>
      <section className="shell hero">
        <div className="hero-art" aria-hidden />
        <div className="hero-copy">
          <h1>Learn by<br />building.</h1>
          <p>Explore free, practical courses in development, design, data, and infrastructure.</p>
          <Search />
        </div>
      </section>
      <section className="shell home-catalog" aria-labelledby="catalog-title">
        <div className="section-header">
          <h2 id="catalog-title">Explore courses</h2>
          <Link href="/courses" className="text-link">View all courses <ArrowRight size={18} aria-hidden /></Link>
        </div>
        {items.length > 0 ? (
          <div className="course-grid">{items.slice(0, 3).map((course) => <CourseCard key={course.slug} course={course} />)}</div>
        ) : <p className="empty">Courses will appear here when they’re published.</p>}
      </section>
    </>
  );
}
