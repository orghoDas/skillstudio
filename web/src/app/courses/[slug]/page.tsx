import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ArrowLeft, Clock3, Layers3 } from "lucide-react";
import { catalogHref, formatDuration, formatLevel, parseFilters } from "@/catalog/filters";
import { withNext } from "@/auth/paths";
import { currentUser } from "@/auth/session";
import { getPublicCourse } from "@/catalog/public-catalog";
import { CourseArtwork } from "@/components/course-card";
import { EnrollForm, WishlistForm } from "@/components/learning-forms";
import { courseState } from "@/learning/service";

export const dynamic = "force-dynamic";
const loadCourse = cache(getPublicCourse);
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const course = await loadCourse((await params).slug);
  return course ? { title: course.title, description: course.summary } : { title: "Course unavailable" };
}

export default async function CourseDetail({ params }: Props) {
  const course = await loadCourse((await params).slug);
  if (!course) notFound();
  const user = await currentUser();
  const state = user ? await courseState(user.id, course.slug) : null;

  return (
    <div className="shell detail-page">
      <Link href="/courses" className="text-link"><ArrowLeft size={17} aria-hidden /> Back to catalog</Link>
      <section className="detail-hero" aria-labelledby="course-title">
        <div>
          <h1 id="course-title">{course.title}</h1>
          <p>{course.summary}</p>
          <div className="detail-meta">
            <Link href={catalogHref(parseFilters({ category: course.categorySlug }))}>{course.categoryName}</Link>
            <span><Layers3 size={16} aria-hidden /> {formatLevel(course.level)}</span>
            <span><Clock3 size={16} aria-hidden /> {formatDuration(course.durationMinutes)}</span>
          </div>
          <div className="button-row">
            {!state ? <Link className="primary-button" href={withNext("/sign-in", `/courses/${course.slug}`)}>Sign in to enroll</Link>
              : state.enrollment ? <a className="primary-button" href={`/learn/${course.slug}`}>{state.enrollment === "completed" ? "Review course" : "Continue learning"}</a>
              : <><EnrollForm slug={course.slug} /><WishlistForm slug={course.slug} saved={state.wishlisted} /></>}
          </div>
        </div>
        <CourseArtwork artwork={course.artwork} />
      </section>
      <section className="detail-section">
        <h2>About this course</h2>
        <p>{course.description}</p>
      </section>
      <section className="detail-section" aria-labelledby="curriculum">
        <h2 id="curriculum">Curriculum</h2>
        {(course.quizCount > 0 || course.hasExam) && <p>Includes {[course.quizCount > 0 && `${course.quizCount} ${course.quizCount === 1 ? "quiz" : "quizzes"}`, course.hasExam && "a final exam"].filter(Boolean).join(" and ")}.</p>}
        {course.modules.length ? course.modules.map((module, index) => (
          <details key={module.id} open={index === 0}>
            <summary>{module.title}<span>{module.lessons.length} {module.lessons.length === 1 ? "lesson" : "lessons"}</span></summary>
            <ul>
              {module.lessons.map((lesson) => <li key={lesson.id}>{lesson.isPreview ? <Link href={`/courses/${course.slug}/lessons/${lesson.id}`}>{lesson.title} <small>Preview</small></Link> : lesson.title}<span>{formatDuration(lesson.durationMinutes)}</span></li>)}
            </ul>
          </details>
        )) : <p>The curriculum is currently empty.</p>}
      </section>
    </div>
  );
}
