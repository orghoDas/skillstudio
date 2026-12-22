import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ArrowLeft } from "lucide-react";
import { startAttemptAction } from "@/assessments/actions";
import { assessmentTitle, plural } from "@/assessments/labels";
import { readAssessment } from "@/assessments/service";
import { requireUser } from "@/auth/session";
import { ActionForm } from "@/components/action-form";
import { SafeMarkdown } from "@/components/lesson-content";
import { TakeForm } from "@/components/take-form";
import { formatTime } from "@/staff/labels";

type Props = { params: Promise<{ assessmentId: string }> };

const load = cache(async (assessmentId: string) => readAssessment((await requireUser()).id, assessmentId));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const assessment = await load((await params).assessmentId);
  return { title: assessment ? assessmentTitle(assessment.lessonTitle) : "Page unavailable", robots: { index: false } };
}

export default async function AssessmentPage({ params }: Props) {
  const { assessmentId } = await params;
  const assessment = await load(assessmentId);
  if (!assessment) notFound();
  const { slug, courseTitle, lessonTitle, lessonId, unlocked, passed, attemptsLeft, open, attempts, timeLimitMinutes } = assessment;
  const title = assessmentTitle(lessonTitle);

  if (open) {
    return (
      <div className="shell workspace-page assessment-page">
        <div><h1>{title}</h1><p className="status-line">{courseTitle}</p></div>
        <TakeForm key={open.id} attemptId={open.id} remainingMs={open.remainingMs} answers={open.answers}
          questions={open.questions.map((question) => ({ ...question, prompt: <SafeMarkdown>{question.prompt}</SafeMarkdown> }))} />
      </div>
    );
  }

  return (
    <div className="shell workspace-page assessment-page">
      {lessonId
        ? <Link href={`/courses/${slug}/lessons/${lessonId}`} className="text-link"><ArrowLeft size={17} aria-hidden /> Back to the lesson</Link>
        : <Link href="/learn" className="text-link"><ArrowLeft size={17} aria-hidden /> My learning</Link>}
      <div><h1>{title}</h1><p className="status-line">{courseTitle}</p></div>
      {passed ? <><p className="notice"><strong>You passed.</strong></p><a className="primary-button" href={`/learn/${slug}`}>Back to the course</a></>
        : !unlocked ? <><p className="notice">{lessonId ? "Finish the lessons before this one first." : "Finish every lesson to open the final exam."}</p><a className="primary-button" href={`/learn/${slug}`}>Go to your next lesson</a></>
        : (
          <>
            <ul className="facts">
              <li>{plural(assessment.questionCount, "question")}. You need {assessment.passingPercent}% to pass.</li>
              <li>{timeLimitMinutes === null ? "No time limit." : `${plural(timeLimitMinutes, "minute")}, counted from when you start. The clock keeps running if you leave.`}</li>
              <li>{attemptsLeft === null ? "You can try as often as you need." : `${plural(attemptsLeft, "attempt")} left.`}</li>
            </ul>
            {attemptsLeft === 0
              ? <p className="notice notice--attention">You’ve used every attempt. Your instructor can allow another one.</p>
              : <ActionForm action={startAttemptAction} values={{ assessmentId }} submit={attempts.length ? "Try again" : "Start"} />}
          </>
        )}
      {attempts.length > 0 && (
        <section className="workspace-section">
          <h2>Your attempts</h2>
          <ul className="row-list">{attempts.map((attempt) => (
            <li key={attempt.id}><Link href={`/attempts/${attempt.id}`}>Attempt {attempt.number}: {attempt.passed ? "passed" : "not passed"}</Link><span>{attempt.correctCount} of {attempt.questionCount} correct · {formatTime(attempt.submittedAt)}</span></li>
          ))}</ul>
        </section>
      )}
    </div>
  );
}
