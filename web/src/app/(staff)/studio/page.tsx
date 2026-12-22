import type { Metadata } from "next";
import Link from "next/link";
import { courseLabel } from "@/authoring/labels";
import { requireInstructor } from "@/authoring/page-access";
import { listOwnedCourses } from "@/authoring/service";
import { TableScroll } from "@/components/table-scroll";

export const metadata: Metadata = { title: "Instructor studio" };

export default async function Studio() {
  const user = await requireInstructor();
  const courses = await listOwnedCourses(user.id);
  return (
    <div className="shell workspace-page">
      <div className="page-title"><h1>Instructor studio</h1><Link className="primary-button" href="/studio/new">New course</Link></div>
      {courses.length ? (
        <TableScroll label="Your courses">
          <table>
            <thead><tr><th scope="col">Course</th><th scope="col">Status</th><th scope="col">Learners</th></tr></thead>
            <tbody>{courses.map((course) => (
              <tr key={course.id}>
                <td><Link href={`/studio/${course.id}`}>{course.title}</Link></td>
                <td>{courseLabel(course.status, course.state, course.feedback)}</td>
                <td className="number">{course.learners}</td>
              </tr>
            ))}</tbody>
          </table>
        </TableScroll>
      ) : <p className="empty">You haven’t created a course yet.</p>}
    </div>
  );
}
