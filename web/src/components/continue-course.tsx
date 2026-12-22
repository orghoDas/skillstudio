import { ArrowRight } from "lucide-react";
import { formatDuration } from "@/catalog/filters";
import type { courseProgress, listLearning } from "@/learning/service";
import { CourseMap } from "./course-map";
import { Progress } from "./progress";

type Props = { course: Awaited<ReturnType<typeof listLearning>>[number]; progress: Awaited<ReturnType<typeof courseProgress>> };

/** The course to pick up again, with finished lessons filled in on its map. */
export function ContinueCourse({ course, progress: { structure, done, examPassed, next } }: Props) {
  return (
    <section className="continue" aria-labelledby="continue-title">
      <CourseMap structure={structure} done={done} examPassed={examPassed} />
      <div>
        <h2 id="continue-title">{course.title}</h2>
        <Progress course={course} />
        <p>Next: {next ? `${next.title}, ${formatDuration(next.minutes)}` : structure.exam ? "Final exam" : "Finish the course"}</p>
        <a className="primary-button" href={`/learn/${course.slug}`}>Continue learning <ArrowRight size={17} aria-hidden /></a>
      </div>
    </section>
  );
}
