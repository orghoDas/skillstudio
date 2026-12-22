import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { ArrowLeft, ArrowRight, Check, Circle, ListTree, Lock, Play } from "lucide-react";
import { currentUser } from "@/auth/session";
import { formatDuration } from "@/catalog/filters";
import { BookmarkForm, CompleteForm, NoteForm } from "@/components/learning-forms";
import { readLesson } from "@/learning/service";
import { videoEmbedUrl } from "@/learning/video";

type Props = { params: Promise<{ slug: string; lessonId: string }> };

const loadLesson = cache(async (slug: string, lessonId: string) =>
  readLesson((await currentUser())?.id ?? null, slug, lessonId));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, lessonId } = await params;
  const result = await loadLesson(slug, lessonId);
  return { title: result.lesson?.title ?? "Lesson", robots: { index: false } };
}

export default async function LessonPage({ params }: Props) {
  const { slug, lessonId } = await params;
  const result = await loadLesson(slug, lessonId);
  if (result.access === "missing") notFound();
  if (result.access === "enroll") redirect(`/courses/${slug}`);
  if (result.access === "locked") {
    return (
      <div className="shell message-page">
        <h1>This lesson is locked</h1>
        <p>Finish the lessons before it to open it.</p>
        <a className="primary-button" href={`/learn/${slug}`}>Go to your next lesson</a>
      </div>
    );
  }

  const { lesson, outline, courseTitle } = result;
  const enrolled = result.access === "enrolled";
  const position = outline.findIndex((step) => step.id === lesson.id);
  const previous = outline.slice(0, position).findLast((step) => step.unlocked);
  const next = outline.slice(position + 1).find((step) => step.unlocked);
  const embed = lesson.kind === "video" ? videoEmbedUrl(lesson.videoUrl) : null;
  const modules = Map.groupBy(outline, (step) => step.moduleId);

  return (
    <div className="shell lesson-layout">
      <div className="lesson-main">
        <div className="lesson-top">
          <Link href={enrolled ? "/learn" : `/courses/${slug}`} className="text-link"><ArrowLeft size={17} aria-hidden /> {enrolled ? "My learning" : courseTitle}</Link>
          <button type="button" className="secondary-button sheet-button" popoverTarget="outline"><ListTree size={16} aria-hidden /> Lessons</button>
        </div>
        <article>
          <p className="course-topic">{courseTitle}</p>
          <h1>{lesson.title}</h1>
          <p className="lesson-meta">{enrolled ? `Lesson ${position + 1} of ${outline.length}` : "Free preview"} · {formatDuration(lesson.durationMinutes)}</p>
          {lesson.kind === "video" && (embed
            ? <iframe className="lesson-video" src={embed} title={`Video: ${lesson.title}`} allow="fullscreen; picture-in-picture; encrypted-media" allowFullScreen />
            : <p className="empty">This video isn’t available right now.</p>)}
          <div className="lesson-body">
            {lesson.body?.split(/\n{2,}/).filter(Boolean).map((paragraph, index) => <p key={index}>{paragraph}</p>)}
          </div>
        </article>
        <div className="lesson-actions">
          {previous && <Link className="secondary-button" href={`/courses/${slug}/lessons/${previous.id}`}><ArrowLeft size={16} aria-hidden /> Previous</Link>}
          {enrolled && !outline[position].completed && <CompleteForm lessonId={lesson.id} />}
          {enrolled && outline[position].completed && <p className="done"><Check size={17} aria-hidden /> Completed</p>}
          {next && <Link className="secondary-button" href={`/courses/${slug}/lessons/${next.id}`}>Next <ArrowRight size={16} aria-hidden /></Link>}
          {enrolled && <BookmarkForm lessonId={lesson.id} saved={result.bookmarked} />}
        </div>
        {enrolled
          ? <NoteForm key={lesson.id} lessonId={lesson.id} note={result.note} />
          : <div className="notice"><p>Enroll for free to open every lesson and keep your place.</p><Link className="primary-button" href={`/courses/${slug}`}>View course</Link></div>}
      </div>
      <aside id="outline" popover="auto" className="sheet lesson-outline" aria-label="Course lessons">
        <div className="sheet-heading"><h2>Lessons</h2><button type="button" className="text-button sheet-button" popoverTarget="outline" popoverTargetAction="hide">Close</button></div>
        {[...modules.values()].map((steps) => (
          <section key={steps[0].moduleId}>
            <h3>{steps[0].moduleTitle}</h3>
            <ol>
              {steps.map((step) => {
                const Icon = step.completed ? Check : !step.unlocked ? Lock : step.kind === "video" ? Play : Circle;
                const status = step.completed ? "Completed" : step.unlocked ? "" : "Locked";
                const label = <><Icon size={15} aria-hidden /><span>{step.title}{status && <small>{status}</small>}</span></>;
                return <li key={step.id}>{step.unlocked
                  ? <Link href={`/courses/${slug}/lessons/${step.id}`} aria-current={step.id === lesson.id ? "page" : undefined}>{label}</Link>
                  : <span className="locked">{label}</span>}</li>;
              })}
            </ol>
          </section>
        ))}
      </aside>
    </div>
  );
}
