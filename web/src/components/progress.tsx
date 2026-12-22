export function Progress({ course }: { course: { title: string; total: number; completed: number } }) {
  return (
    <div className="progress">
      <progress max={Math.max(course.total, 1)} value={course.completed} aria-label={`${course.title} progress`} />
      <span>{course.completed} of {course.total} lessons</span>
    </div>
  );
}
