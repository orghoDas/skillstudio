import Link from "next/link";
import { plural } from "@/assessments/labels";
import { formatDuration, formatLevel } from "@/catalog/filters";
import type { PublicCourseCard } from "@/catalog/public-catalog";

type Course = Pick<PublicCourseCard, "slug" | "title" | "level" | "categoryName" | "durationMinutes" | "structure">;

/** A course's real contents, written the way code would declare them. */
export function CourseSource({ course, linked, heading: Heading = "h2", id }: { course: Course; linked?: boolean; heading?: "h1" | "h2"; id?: string }) {
  const { modules, exam, quizPercent } = course.structure;
  const lessons = modules.flatMap((module) => module.lessons);
  const quizzes = lessons.filter((lesson) => lesson.quiz).length;
  const rows: [string, string | false][] = [
    ["topic", course.categoryName],
    ["level", formatLevel(course.level)],
    ["length", formatDuration(course.durationMinutes)],
    ["modules", String(modules.length)],
    ["lessons", String(lessons.length)],
    ["quiz", quizzes > 0 && `${quizzes === 1 ? "" : `${quizzes}, `}${quizPercent ? `${quizPercent}% to pass` : "graded"}`],
    ["exam", exam ? [exam.timeLimitMinutes !== null && plural(exam.timeLimitMinutes, "minute"), exam.maxAttempts !== null && plural(exam.maxAttempts, "attempt"), `${exam.passingPercent}% to pass`].filter(Boolean).join(", ") : false],
    ["finish", "Certificate"],
  ];
  return (
    <div className="source">
      <Heading id={id} className="line"><span className="keyword" aria-hidden>course </span>{linked ? <Link href={`/courses/${course.slug}`}>{course.title}</Link> : course.title}<span className="punctuation" aria-hidden>{" {"}</span></Heading>
      <dl>{rows.map(([name, value]) => value && <div key={name} className="line"><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
      <p className="line punctuation" aria-hidden>{"}"}</p>
    </div>
  );
}
