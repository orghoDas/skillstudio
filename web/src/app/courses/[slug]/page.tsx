import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ChevronRight } from "lucide-react";
import { plural } from "@/assessments/labels";
import { catalogHref, formatDuration, parseFilters } from "@/catalog/filters";
import { withNext } from "@/auth/paths";
import { currentUser } from "@/auth/session";
import { getPublicCourse } from "@/catalog/public-catalog";
import { CourseMap, describeStructure } from "@/components/course-map";
import { CourseSource } from "@/components/course-source";
import { EnrollForm, WishlistForm } from "@/components/learning-forms";
import { courseProgress, courseState, listLearning } from "@/learning/service";

export const dynamic = "force-dynamic";
const loadCourse = cache(getPublicCourse);
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const course = await loadCourse((await params).slug);
  return course ? { title: course.title, description: course.summary, alternates: { canonical: `/courses/${course.slug}` } } : { title: "Course unavailable" };
}

export default async function CourseDetail({ params }: Props) {
  const course = await loadCourse((await params).slug);
  if (!course) notFound();
  const user = await currentUser();
  const state = user ? await courseState(user.id, course.slug) : null;
  const enrolled = user && state?.enrollment ? (await listLearning(user.id)).find((item) => item.slug === course.slug) : undefined;
  // A learner on an older version has different lessons, which this version's map can't show.
  const progress = enrolled && await courseProgress(enrolled).then((mine) => mine.structure.modules[0]?.id === course.structure.modules[0]?.id ? mine : undefined);
  const here = `/courses/${course.slug}`;

  const { structure } = course;

  return (
    <div className="course-page">
      <div className="listing"><CourseSource course={course} heading="h1" id="course-title" /></div>
      <aside className="course-panel" aria-label="Enrollment">
        <CourseMap structure={structure} done={progress?.done} examPassed={progress?.examPassed} />
        {!state ? (
          <>
            <Link className="primary-button" href={withNext("/sign-up", here)}>Create a free account</Link>
            <Link className="secondary-button" href={withNext("/sign-in", here)}>Sign in to enroll</Link>
          </>
        ) : state.enrollment ? <a className="primary-button" href={`/learn/${course.slug}`}>{state.enrollment === "completed" ? "Review course" : "Continue learning"}</a>
          : <><EnrollForm slug={course.slug} /><WishlistForm slug={course.slug} saved={state.wishlisted} /></>}
        <p>{progress ? "Finished lessons are filled in above." : state?.enrollment ? "Your place is saved." : "Free, with a certificate when you finish."}</p>
        <Link className="text-link" href={catalogHref(parseFilters({ category: course.categorySlug }))}>More in {course.categoryName}</Link>
      </aside>
      <div className="course-details">
        <section className="detail-section">
          <h2>About this course</h2>
          <p className="lead">{course.summary}</p>
          <p className="preserve-lines">{course.description}</p>
        </section>
        <section className="detail-section" aria-labelledby="curriculum">
          <h2 id="curriculum">Curriculum</h2>
          {structure.modules.length ? <><p>Includes {describeStructure(structure)}.</p>{structure.modules.map((module, index) => (
            <details key={module.id} className="folder" open={index === 0}>
              <summary><ChevronRight size={16} aria-hidden /><h3>{module.title}</h3><span>{plural(module.lessons.length, "lesson")}</span></summary>
              <ul>
                {module.lessons.map((lesson) => (
                  <li key={lesson.id}>
                    <span>{lesson.isPreview ? <Link href={`/courses/${course.slug}/lessons/${lesson.id}`}>{lesson.title}</Link> : lesson.title}{lesson.isPreview && <small> Preview</small>}{lesson.quiz && <small> Quiz</small>}</span>
                    <span className="number">{formatDuration(lesson.minutes)}</span>
                  </li>
                ))}
              </ul>
            </details>
          ))}</> : <p>The curriculum is currently empty.</p>}
        </section>
      </div>
    </div>
  );
}
