import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import type { SearchParams } from "@/articles/filters";
import { getDecided } from "@/articles/moderation";
import { listReviews } from "@/articles/service";
import { ForgetDrafts } from "@/components/forget-drafts";
import { OpsNav } from "@/components/ops";
import { StaffTable } from "@/components/staff-table";
import { isId } from "@/forms/fields";
import { requireStaff } from "@/staff/access";
import { formatTime, reviewDraft } from "@/staff/labels";

export const metadata: Metadata = { title: "Reviews" };

export default async function Reviews({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const staff = await requireStaff("reviews_view");
  const { decided } = await searchParams;
  const [reviews, done] = await Promise.all([listReviews(), isId(decided) ? getDecided(decided) : null]);
  return (
    <div className="shell workspace-page">
      <OpsNav permissions={staff.permissions} />
      <h1>Reviews</h1>
      {/* The queue shows 100 at most, so a full one can't tell which drafts are finished with. */}
      {reviews.length < 100 && <ForgetDrafts start={`${staff.id}:`} except={reviews.map(({ id, submittedAt }) => reviewDraft(staff.id, id, submittedAt!))} />}
      {done && done.state !== "in_review" && <p className="form-message" role="status"><Check size={18} aria-hidden /> <span>{done.state === "published" ? `“${done.title}” is published. ${done.author} will get an email.` : `“${done.title}” is back with ${done.author}, who will get an email.`}</span></p>}
      {reviews.length ? (
        <StaffTable label="Articles waiting for review" columns={["Article", "Author", "Kind", "Topic", "Submitted"]} rows={reviews.map((review) => ({ key: review.id, cells: [
          <Link key="link" href={`/ops/reviews/${review.id}`}>{review.title}</Link>, review.author,
          review.returned ? "Resubmitted" : review.number > 1 ? "Update" : review.trust === "new" ? "First article" : "New article",
          review.topic, <span key="time" className="number">{review.submittedAt && formatTime(review.submittedAt)}</span>,
        ] }))} />
      ) : <p className="empty">No articles are waiting for review.</p>}
    </div>
  );
}
