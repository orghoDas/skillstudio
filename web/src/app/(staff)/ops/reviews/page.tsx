import type { Metadata } from "next";
import Link from "next/link";
import { listReviews } from "@/articles/service";
import { OpsNav } from "@/components/ops";
import { TableScroll } from "@/components/table-scroll";
import { requireStaff } from "@/staff/access";
import { formatTime } from "@/staff/labels";

export const metadata: Metadata = { title: "Reviews" };

export default async function Reviews() {
  const staff = await requireStaff("reviews_view");
  const reviews = await listReviews();
  return (
    <div className="shell workspace-page">
      <OpsNav permissions={staff.permissions} />
      <h1>Reviews</h1>
      {reviews.length ? (
        <TableScroll label="Articles waiting for review"><table>
          <thead><tr><th scope="col">Article</th><th scope="col">Author</th><th scope="col">Topic</th><th scope="col">Submitted</th></tr></thead>
          <tbody>{reviews.map((review) => (
            <tr key={review.id}>
              <td><Link href={`/ops/reviews/${review.id}`}>{review.title}</Link></td><td>{review.author}</td>
              <td>{review.topic}</td><td className="number">{review.submittedAt && formatTime(review.submittedAt)}</td>
            </tr>
          ))}</tbody>
        </table></TableScroll>
      ) : <p className="empty">No articles are waiting for review.</p>}
    </div>
  );
}
