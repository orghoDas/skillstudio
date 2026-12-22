import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { currentUser } from "@/auth/session";
import { listCatalog } from "@/catalog/public-catalog";
import { parseFilters } from "@/catalog/filters";
import { ContinueCourse } from "@/components/continue-course";
import { CourseRow } from "@/components/course-card";
import { CourseMap } from "@/components/course-map";
import { CourseSource } from "@/components/course-source";
import { Search } from "@/components/search";
import { courseProgress, listLearning } from "@/learning/service";

export const dynamic = "force-dynamic";

/** The course a signed-in learner was last studying. The home page still loads without it. */
async function resumable() {
  const user = await currentUser();
  const course = user && (await listLearning(user.id)).find((item) => item.status === "active");
  return course ? { course, progress: await courseProgress(course) } : null;
}

export default async function Home() {
  const [{ items }, current] = await Promise.all([
    listCatalog(parseFilters({})),
    resumable().catch((error: unknown) => {
      console.error("Resume lookup failed:", error instanceof Error ? error.message : "unknown error");
      return null;
    }),
  ]);
  // The fullest recent course shows best what a course is made of.
  const featured = items.find((course) => course.structure.exam) ?? items[0];
  const listed = current ? items : items.filter((course) => course !== featured);

  return (
    <div className="home">
      <div className="listing">
        <section className="hero">
          <h1 className="line">Learn by<br />building.<span className="cursor" aria-hidden /></h1>
          <p className="line">Free courses in development, design, data and infrastructure.</p>
          <div className="line"><Search /></div>
        </section>
        {current ? <ContinueCourse {...current} /> : featured && <CourseSource course={featured} linked />}
        <section className="home-catalog" aria-labelledby="catalog-title">
          <div className="section-header">
            <h2 id="catalog-title">Explore courses</h2>
            <Link href="/courses" className="text-link">View all courses <ArrowRight size={18} aria-hidden /></Link>
          </div>
          {listed.length > 0 ? <div className="course-list">{listed.slice(0, 4).map((course) => <CourseRow key={course.slug} course={course} />)}</div>
            : !items.length && <p className="empty">Courses will appear here when they’re published.</p>}
        </section>
      </div>
      <div className="minimap" aria-hidden>{items.map((course) => <CourseMap key={course.slug} structure={course.structure} />)}</div>
    </div>
  );
}
