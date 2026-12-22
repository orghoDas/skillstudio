import Link from "next/link";
import { ArrowUpRight, Braces, Clock3, Database, Layers3, Server } from "lucide-react";
import { formatDuration, formatLevel } from "@/catalog/filters";
import type { PublicCourseCard } from "@/catalog/public-catalog";

const artIcons = { terminal: Braces, design: Layers3, data: Database, cloud: Server };

export function CourseArtwork({ artwork }: { artwork: PublicCourseCard["artwork"] }) {
  const Icon = artIcons[artwork];
  return (
    <div className={`course-art course-art--${artwork}`} aria-hidden>
      <span className="art-outline art-outline--outer" />
      <span className="art-outline art-outline--inner" />
      <Icon className="art-glyph" strokeWidth={1.2} />
    </div>
  );
}

export function CourseCard({ course }: { course: PublicCourseCard }) {
  return (
    <article className="course-card">
      <Link className="course-link" href={`/courses/${course.slug}`}>
        <CourseArtwork artwork={course.artwork} />
        <div className="course-info">
          <p className="course-topic">{course.categoryName}</p>
          <h3>{course.title} <ArrowUpRight size={19} aria-hidden /></h3>
          <p className="course-summary">{course.summary}</p>
          <div className="course-meta">
            <span>{formatLevel(course.level)}</span>
            <span><Clock3 size={14} aria-hidden />{formatDuration(course.durationMinutes)}</span>
          </div>
        </div>
      </Link>
    </article>
  );
}
