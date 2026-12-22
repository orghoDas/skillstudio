import { Search as SearchIcon } from "lucide-react";

export function Search({ initial = "" }: { initial?: string }) {
  return (
    <form action="/courses" className="search" role="search" aria-label="Course search" key={initial}>
      <label htmlFor="course-query" className="visually-hidden">Search courses</label>
      <SearchIcon size={20} aria-hidden />
      <input id="course-query" name="q" type="search" defaultValue={initial} maxLength={100} placeholder="Search by name or topic" />
      <button type="submit">Find a course</button>
    </form>
  );
}
