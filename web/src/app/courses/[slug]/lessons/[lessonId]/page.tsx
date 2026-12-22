import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { ArrowLeft, ArrowRight, Check, Circle, ListTree, Lock, Play, X } from "lucide-react";
import { withNext } from "@/auth/paths";
import { currentUser } from "@/auth/session";
import { formatDuration } from "@/catalog/filters";
import { CloseOnFollow } from "@/components/close-on-follow";
import { BookmarkForm, CompleteForm, EnrollForm, NoteForm } from "@/components/learning-forms";
import { LessonContent } from "@/components/lesson-content";
import { Progress } from "@/components/progress";
import { readLesson } from "@/learning/service";

type Props = { params: Promise<{ slug: string; lessonId: string }> };

const loadLesson = cache(async (slug: string, lessonId: string) =>
  readLesson((await currentUser())?.id ?? null, slug, lessonId));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, lessonId } = await params;
  const result = await loadLesson(slug, lessonId);
  return { title: result.access === "locked" ? "Locked lesson" : result.lesson?.title ?? "Lesson", robots: { index: false } };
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

  const { lesson, outline, courseTitle, quiz, exam } = result;
  const enrolled = result.access === "enrolled";
  const signedIn = Boolean(await currentUser());
  const position = outline.findIndex((step) => step.id === lesson.id);
  const previous = outline.slice(0, position).findLast((step) => step.unlocked);
  const next = outline.slice(position + 1).find((step) => step.unlocked);
  const modules = Map.groupBy(outline, (step) => step.moduleId);

  return (
    <div className="lesson-layout">
      <CloseOnFollow id="outline" className="sheet lesson-outline tree" label="Course lessons">
        <a className="skip-link" href="#lesson">Skip the lesson list</a>
        <div className="outline-title"><h2>{courseTitle}</h2><button type="button" className="icon-button sheet-button" popoverTarget="outline" popoverTargetAction="hide" aria-label="Close lessons"><X size={18} aria-hidden /></button></div>
        {enrolled && <Progress course={{ title: courseTitle, total: outline.length, completed: outline.filter((step) => step.completed).length }} />}
        {[...modules.values()].map((steps) => (
          <section key={steps[0].moduleId}>
            <h3>{steps[0].moduleTitle}</h3>
            <ol>
              {steps.map((step) => {
                const Icon = step.completed ? Check : !step.unlocked ? Lock : step.kind === "video" ? Play : Circle;
                const status = step.completed ? "Completed" : !step.unlocked ? "Locked" : step.hasQuiz ? "Quiz" : "";
                const label = <><Icon size={15} aria-hidden /><span>{step.title}{status && <small>{status}</small>}</span></>;
                return <li key={step.id}>{step.unlocked
                  ? <Link href={`/courses/${slug}/lessons/${step.id}`} aria-current={step.id === lesson.id ? "page" : undefined}>{label}</Link>
                  : <span className="locked">{label}</span>}</li>;
              })}
            </ol>
          </section>
        ))}
        {exam && (
          <section>
            <h3>Final exam</h3>
            {exam.unlocked
              ? <Link href={`/assessments/${exam.id}`}>{exam.passed ? <Check size={15} aria-hidden /> : <Circle size={15} aria-hidden />}<span>Final exam{exam.passed && <small>Passed</small>}</span></Link>
              : <span className="locked"><Lock size={15} aria-hidden /><span>Final exam<small>Locked</small></span></span>}
          </section>
        )}
      </CloseOnFollow>
      <div className="lesson-main" id="lesson" tabIndex={-1}>
        <div className="lesson-top">
          <Link href={enrolled ? "/learn" : `/courses/${slug}`} className="text-link"><ArrowLeft size={17} aria-hidden /> {enrolled ? "My learning" : courseTitle}</Link>
          <button type="button" className="secondary-button sheet-button" popoverTarget="outline"><ListTree size={16} aria-hidden /> Lessons</button>
        </div>
        <article>
          <h1>{lesson.title}</h1>
          <p className="lesson-meta">{courseTitle} · {enrolled ? `Lesson ${position + 1} of ${outline.length}` : "Free preview"} · {formatDuration(lesson.durationMinutes)}</p>
          <LessonContent title={lesson.title} kind={lesson.kind} videoUrl={lesson.videoUrl ?? null} body={lesson.body ?? ""} />
        </article>
        {(enrolled || previous || next) && <div className="lesson-actions">
          {previous && <Link className="secondary-button" href={`/courses/${slug}/lessons/${previous.id}`}><ArrowLeft size={16} aria-hidden /> Previous</Link>}
          {enrolled && !outline[position].completed && (quiz && !quiz.passed
            ? <Link className="primary-button" href={`/assessments/${quiz.id}`}>Take the quiz to continue</Link>
            : <CompleteForm lessonId={lesson.id} />)}
          {enrolled && outline[position].completed && <p className="done"><Check size={17} aria-hidden /> Completed</p>}
          {next && <Link className="secondary-button" href={`/courses/${slug}/lessons/${next.id}`}>Next <ArrowRight size={16} aria-hidden /></Link>}
          {!next && exam?.unlocked && !exam.passed && <Link className="primary-button" href={`/assessments/${exam.id}`}>Go to the final exam</Link>}
          {quiz?.passed && <Link className="secondary-button" href={`/assessments/${quiz.id}`}>Quiz results</Link>}
          {enrolled && <BookmarkForm lessonId={lesson.id} saved={result.bookmarked} />}
        </div>}
        {enrolled
          ? <NoteForm key={lesson.id} lessonId={lesson.id} note={result.note} />
          : <div className="notice"><p>Enroll to open every lesson and keep your place. It’s free.</p>
            {signedIn ? <EnrollForm slug={slug} /> : <div className="button-row"><Link className="primary-button" href={withNext("/sign-up", `/courses/${slug}`)}>Create a free account</Link><Link className="secondary-button" href={withNext("/sign-in", `/courses/${slug}`)}>Sign in to enroll</Link></div>}
          </div>}
      </div>
    </div>
  );
}
