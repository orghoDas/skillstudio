import type { Metadata } from "next";
import Link from "next/link";
import { listReviews } from "@/authoring/service";
import { OpsNav } from "@/components/ops";
import { TableScroll } from "@/components/table-scroll";
import { requireStaff } from "@/staff/access";
import { formatTime } from "@/staff/labels";

export const metadata: Metadata = { title: "Course reviews" };

export default async function Reviews() {
  const staff = await requireStaff("reviews_view");
  const reviews = await listReviews();
  return (
    <div className="shell workspace-page">
      <OpsNav permissions={staff.permissions} />
      <h1>Course reviews</h1>
      {reviews.length ? (
        <TableScroll label="Courses waiting for review"><table>
          <thead><tr><th scope="col">Course</th><th scope="col">Instructor</th><th scope="col">Version</th><th scope="col">Submitted</th></tr></thead>
          <tbody>{reviews.map((review) => (
            <tr key={review.id}>
              <td><Link href={`/ops/reviews/${review.id}`}>{review.title}</Link></td><td>{review.owner ?? "Unassigned"}</td>
              <td>{review.number === 1 ? "First version" : `Revision ${review.number}`}</td><td className="number">{review.submittedAt && formatTime(review.submittedAt)}</td>
            </tr>
          ))}</tbody>
        </table></TableScroll>
      ) : <p className="empty">No courses are waiting for review.</p>}
    </div>
  );
}
