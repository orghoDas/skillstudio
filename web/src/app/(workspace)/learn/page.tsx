import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { requireUser } from "@/auth/session";
import type { SearchParams } from "@/catalog/filters";
import { CourseArtwork } from "@/components/course-card";
import { listLearning } from "@/learning/service";

export const metadata: Metadata = { title: "My learning" };

type Item = Awaited<ReturnType<typeof listLearning>>[number];

function Progress({ course }: { course: Item }) {
  return (
    <div className="progress">
      <progress max={Math.max(course.total, 1)} value={course.completed} aria-label={`${course.title} progress`} />
      <span>{course.completed} of {course.total} lessons</span>
    </div>
  );
}

export default async function Learning({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requireUser();
  const { finished } = await searchParams;
  const all = await listLearning(user.id);
  const active = all.filter((course) => course.status === "active");
  const completed = all.filter((course) => course.status === "completed");
  const justFinished = completed.find((course) => course.slug === finished);
  const [current, ...others] = active;

  return (
    <div className="shell workspace-page">
      <h1>My learning</h1>
      {justFinished && <p className="notice" role="status">You finished {justFinished.title}. Nice work. <Link href="/certificates" className="text-link">Get your certificate</Link></p>}
      {current && (
        <section className="continue" aria-labelledby="continue-title">
          <CourseArtwork artwork={current.artwork} />
          <div>
            <h2 id="continue-title">{current.title}</h2>
            <Progress course={current} />
            <a className="primary-button" href={`/learn/${current.slug}`}>Continue learning <ArrowRight size={17} aria-hidden /></a>
          </div>
        </section>
      )}
      {all.length === 0 && (
        <div className="empty"><p>You haven’t enrolled in a course yet. Every course is free.</p><Link href="/courses" className="text-link">Browse courses <ArrowRight size={16} aria-hidden /></Link></div>
      )}
      {[{ title: "In progress", items: others }, { title: "Completed", items: completed }].map(({ title, items }) => items.length > 0 && (
        <section key={title} className="workspace-section">
          <h2>{title}</h2>
          <ul className="row-list">
            {items.map((course) => (
              <li key={course.slug}>
                <a href={`/learn/${course.slug}`}>{course.title}</a>
                <Progress course={course} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
