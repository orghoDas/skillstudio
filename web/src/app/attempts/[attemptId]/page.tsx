import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Check, X } from "lucide-react";
import { assessmentTitle, plural } from "@/assessments/labels";
import { readResult } from "@/assessments/service";
import { requireUser } from "@/auth/session";
import { SafeMarkdown } from "@/components/lesson-content";

export const metadata: Metadata = { title: "Results", robots: { index: false } };

export default async function ResultPage({ params }: { params: Promise<{ attemptId: string }> }) {
  const user = await requireUser();
  const result = await readResult(user.id, (await params).attemptId);
  if (!result) notFound();
  if (result.open) redirect(`/assessments/${result.assessmentId}`);
  const { review, attemptsLeft } = result;
  const again = !result.assessmentPassed && attemptsLeft !== 0;

  return (
    <div className="shell workspace-page assessment-page">
      <section className={result.passed ? "triumph" : "result"}>
        <h1>{result.passed ? "You passed" : "Not passed yet"}</h1>
        <p>{result.correctCount} of {result.questionCount} correct. You need {result.passingPercent}% to pass.{result.timedOut && " Time ran out, so your saved answers were graded."}</p>
        <p>{assessmentTitle(result.lessonTitle)}, attempt {result.number}, in {result.courseTitle}</p>
        <div className="button-row">
        {again
          ? <Link className="primary-button" href={`/assessments/${result.assessmentId}`}>Try again</Link>
          : result.assessmentPassed && (result.lessonId
            ? <a className="primary-button" href={`/learn/${result.slug}`}>Continue the course</a>
            : <><Link className="primary-button" href="/certificates">Get your certificate</Link><a className="secondary-button" href={`/learn?finished=${result.slug}`}>Back to my learning</a></>)}
          {!result.assessmentPassed && <Link className="secondary-button" href={result.lessonId ? `/courses/${result.slug}/lessons/${result.lessonId}` : `/courses/${result.slug}`}>{result.lessonId ? "Review the lesson" : "Review the course"}</Link>}
          <Link className="secondary-button" href={`/assessments/${result.assessmentId}`}>All attempts</Link>
        </div>
      </section>
      {!result.assessmentPassed && (again
        ? <p>{attemptsLeft === null ? "You can try as often as you need." : `${plural(attemptsLeft, "attempt")} left.`}</p>
        : <p className="notice notice--attention">You’ve used every attempt. Your instructor can allow another one.</p>)}
      {review ? (
        <section aria-label="Answers">
          {review.map((question, index) => (
            <section key={question.id} className="question">
              <h2>Question {index + 1}: {question.answer === question.correctOption ? "correct" : question.answer === null ? "not answered" : "incorrect"}</h2>
              <div className="lesson-body"><SafeMarkdown>{question.prompt}</SafeMarkdown></div>
              <ul className="choices">{question.options.map((option, value) => {
                const correct = value === question.correctOption;
                const mine = value === question.answer;
                return (
                  <li key={value} className={`choice${correct ? " choice--correct" : mine ? " choice--wrong" : ""}`}>
                    {correct ? <Check size={18} aria-hidden /> : mine ? <X size={18} aria-hidden /> : <span className="choice-gap" />}<span>{option}</span>{(correct || mine) && <small>{correct ? mine ? "Your answer, correct" : "Correct answer" : "Your answer"}</small>}
                  </li>
                );
              })}</ul>
              {question.explanation && <p>{question.explanation}</p>}
            </section>
          ))}
        </section>
      ) : result.release === "after_finished" && <p>{attemptsLeft === null ? "Correct answers appear once you pass." : "Correct answers appear once you pass or use every attempt."}</p>}
    </div>
  );
}
