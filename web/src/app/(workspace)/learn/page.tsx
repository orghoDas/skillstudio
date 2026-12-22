import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { plural } from "@/assessments/labels";
import { requireUser } from "@/auth/session";
import type { SearchParams } from "@/catalog/filters";
import { ContinueCourse } from "@/components/continue-course";
import { Progress } from "@/components/progress";
import { courseProgress, listLearning } from "@/learning/service";

export const metadata: Metadata = { title: "My learning" };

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
      {justFinished && (
        <section className="triumph" role="status">
          <h2>You finished {justFinished.title}.</h2>
          <p>All {plural(justFinished.total, "lesson")} are done. Your certificate is ready.</p>
          <Link href="/certificates" className="primary-button">Get your certificate <ArrowRight size={17} aria-hidden /></Link>
        </section>
      )}
      {current && <ContinueCourse course={current} progress={await courseProgress(current)} />}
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
                {course.status === "completed" && <Link className="inline-link" href="/certificates" aria-label={`Certificate for ${course.title}`}>Certificate</Link>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
