import Link from "next/link";
import { Braces, Database, Layers3, Server } from "lucide-react";
import { formatDuration, formatLevel } from "@/catalog/filters";
import type { PublicCourseCard } from "@/catalog/public-catalog";
import { CourseMap, describeStructure } from "./course-map";

const icons = { terminal: Braces, design: Layers3, data: Database, cloud: Server };

export function CourseIcon({ artwork }: { artwork: PublicCourseCard["artwork"] }) {
  const Icon = icons[artwork];
  return <Icon size={16} aria-hidden />;
}

export function CourseRow({ course }: { course: PublicCourseCard }) {
  return (
    <article className="course-row">
      <CourseMap structure={course.structure} />
      <div>
        <h3><Link href={`/courses/${course.slug}`}>{course.title}</Link></h3>
        <p>{course.summary}</p>
        <p className="course-contents">{describeStructure(course.structure)}</p>
      </div>
      <ul className="course-facts">
        <li>{course.categoryName}</li>
        <li>{formatLevel(course.level)}</li>
        <li>{formatDuration(course.durationMinutes)}</li>
      </ul>
    </article>
  );
}
