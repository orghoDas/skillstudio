import type { Structure } from "@/catalog/structure";
import { plural } from "@/assessments/labels";

const width = 160;
const row = 10;

/** What a course contains, in one sentence. */
export function describeStructure({ modules, exam }: Structure) {
  const lessons = modules.flatMap((module) => module.lessons);
  const quizzes = lessons.filter((lesson) => lesson.quiz).length;
  const parts = [plural(modules.length, "module"), plural(lessons.length, "lesson"), quizzes > 0 && (quizzes === 1 ? "1 quiz" : `${quizzes} quizzes`), exam && "a final exam"]
    .filter(Boolean);
  return new Intl.ListFormat("en-GB").format(parts as string[]);
}

/**
 * A course as a code minimap: a short line for each module, a longer one for each
 * lesson by its length, a box where a quiz sits, and a solid bar for the final exam.
 * With `done`, finished parts are filled and the rest are outlined.
 */
export function CourseMap({ structure, done, examPassed }: { structure: Structure; done?: ReadonlySet<string>; examPassed?: boolean }) {
  const longest = Math.max(1, ...structure.modules.flatMap((module) => module.lessons.map((lesson) => lesson.minutes)));
  const lines: React.ReactNode[] = [];
  let y = 2;
  for (const module of structure.modules) {
    lines.push(<rect key={module.id} className="map-module" x={0} y={y} width={Math.min(70, 18 + module.title.length * 2)} height={4} />);
    y += row;
    for (const lesson of module.lessons) {
      const length = Math.round(14 + lesson.minutes / longest * 104);
      const state = !done ? "map-lesson" : done.has(lesson.id) ? "map-done" : "map-open";
      lines.push(<rect key={lesson.id} className={state} x={12.5} y={y + .5} width={length} height={4} />);
      if (lesson.quiz) lines.push(<rect key={`${lesson.id}-quiz`} className={done?.has(lesson.id) ? "map-done" : "map-quiz"} x={length + 18.5} y={y - .5} width={6} height={6} />);
      y += row;
    }
    y += 4;
  }
  if (structure.exam) {
    lines.push(<rect key="exam" className={done && !examPassed ? "map-open" : "map-exam"} x={.5} y={y + .5} width={width - 1} height={5} />);
    y += row;
  }
  return <svg className="course-map" viewBox={`0 0 ${width} ${Math.max(y, 24)}`} aria-hidden focusable="false">{lines}</svg>;
}
