"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { saveAnswersAction, submitAttemptAction } from "@/assessments/actions";
import { FormMessage, SubmitButton } from "./form";

type Props = {
  attemptId: string;
  /** Time left by the server's clock, or null without a limit. */
  remainingMs: number | null;
  answers: Record<string, number>;
  questions: { id: string; prompt: React.ReactNode; options: string[] }[];
};

const statusText = { saved: "Answers saved", saving: "Saving…", failed: "Not saved yet. Trying again…" } as const;
const clock = (ms: number) => {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

/**
 * Each answer is saved as it's chosen, so a closed tab loses nothing. The timer
 * here only informs: the server decides when an attempt is over.
 */
export function TakeForm({ attemptId, remainingMs, answers: initial, questions }: Props) {
  const router = useRouter();
  const [answers, setAnswers] = useState(initial);
  const [status, setStatus] = useState<keyof typeof statusText>("saved");
  const [left, setLeft] = useState(remainingMs);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>();
  const latest = useRef(initial);
  const saving = useRef(false);
  const done = useRef(false);

  const submit = useCallback(async () => {
    if (done.current) return;
    done.current = true;
    setSubmitting(true);
    setError(undefined);
    const result = await submitAttemptAction(attemptId, latest.current)
      .catch(() => ({ error: "Couldn’t reach the server. Check your connection and submit again." }));
    if (!result.error) return router.replace(`/attempts/${attemptId}`);
    done.current = false;
    setSubmitting(false);
    setError(result.error);
  }, [attemptId, router]);

  // One save at a time, always with the newest answers, until the server has them.
  const save = useCallback(async () => {
    if (saving.current) return;
    saving.current = true;
    setStatus("saving");
    while (!done.current) {
      const sent = latest.current;
      const result = await saveAnswersAction(attemptId, sent).catch(() => "retry" as const);
      if (result === "over") {
        router.replace(`/attempts/${attemptId}`);
        break;
      }
      if (result === "retry") {
        setStatus("failed");
        await new Promise((resolve) => setTimeout(resolve, 3000));
      } else if (sent === latest.current) {
        setStatus("saved");
        break;
      }
    }
    saving.current = false;
  }, [attemptId, router]);

  useEffect(() => {
    if (remainingMs === null) return;
    const end = Date.now() + remainingMs;
    let tried = false;
    const timer = setInterval(() => {
      const now = Math.max(0, end - Date.now());
      setLeft(now);
      if (now === 0 && !tried) {
        tried = true;
        void submit();
      }
    }, 500);
    return () => clearInterval(timer);
  }, [remainingMs, submit]);

  const missing = questions.length - Object.keys(answers).length;
  const minutes = left === null ? null : Math.ceil(left / 60_000);
  return (
    <form onSubmit={(event) => {
      event.preventDefault();
      if (missing > 0 && left !== 0 && !window.confirm(`${missing} ${missing === 1 ? "question has" : "questions have"} no answer. Submit anyway?`)) return;
      void submit();
    }}>
      <div className="exam-bar">
        <span>{questions.length - missing} of {questions.length} answered</span>
        <span role="status">{status === "saved" && Object.keys(answers).length === 0 ? "Answers save as you go" : statusText[status]}</span>
        {left !== null && <span className={left < 60_000 ? "low" : undefined}>Time left <strong role="timer">{clock(left)}</strong></span>}
      </div>
      <p className="visually-hidden" aria-live="assertive">{minutes === 5 || minutes === 1 ? `${minutes} ${minutes === 1 ? "minute" : "minutes"} left` : ""}</p>
      {questions.map((question, index) => (
        <div key={question.id} className="question" role="radiogroup" aria-labelledby={`q-${question.id}`}>
          <h2>Question {index + 1}</h2>
          <div id={`q-${question.id}`} className="lesson-body">{question.prompt}</div>
          <div className="choices">{question.options.map((option, value) => (
            <label key={value} className="choice">
              <input type="radio" name={question.id} checked={answers[question.id] === value} disabled={submitting} onChange={() => {
                latest.current = { ...latest.current, [question.id]: value };
                setAnswers(latest.current);
                void save();
              }} />
              <span>{option}</span>
            </label>
          ))}</div>
        </div>
      ))}
      <div className="button-row">
        <SubmitButton pending={submitting}>Submit answers</SubmitButton>
        <FormMessage error={error} />
      </div>
    </form>
  );
}
