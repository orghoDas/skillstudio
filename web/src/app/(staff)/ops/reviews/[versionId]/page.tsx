import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getReview } from "@/authoring/service";
import { formatDuration, formatLevel } from "@/catalog/filters";
import { ActionForm } from "@/components/action-form";
import { TextArea } from "@/components/form";
import { VersionContent } from "@/components/lesson-content";
import { AuditTable } from "@/components/ops";
import { isId } from "@/forms/fields";
import { requireStaff } from "@/staff/access";
import { decideReviewAction } from "@/staff/actions";
import { listAudit } from "@/staff/people";

export const metadata: Metadata = { title: "Review course" };

export default async function Review({ params }: { params: Promise<{ versionId: string }> }) {
  const staff = await requireStaff("reviews_view");
  const { versionId } = await params;
  const review = isId(versionId) ? await getReview(versionId) : null;
  if (!review?.version.submittedAt) notFound();
  const { version, modules, sets } = review;
  const own = review.ownerId === staff.id && !staff.superuser;
  const values = { versionId, submittedAt: version.submittedAt!.toISOString() };
  const history = await listAudit(1, { targetId: review.courseId });
  return (
    <div className="shell workspace-page">
      <Link href="/ops/reviews" className="text-link"><ArrowLeft size={17} aria-hidden /> Course reviews</Link>
      <div>
        <h1>{version.title}</h1>
        <p className="status-line">{review.owner ?? "Unassigned"} · {review.category} · {formatLevel(version.level)} · {formatDuration(version.durationMinutes)} · {version.number === 1 ? "First version" : `Revision ${version.number}`}</p>
      </div>
      <VersionContent version={version} modules={modules} sets={sets} />
      {!staff.permissions.has("reviews_decide") ? <p className="notice">You can read reviews but not decide them.</p>
        : own ? <p className="notice">Another reviewer must decide on your own course.</p>
        : (
          <section className="workspace-section decision" aria-labelledby="decision-title">
            <h2 id="decision-title">Decision</h2>
            <ActionForm action={decideReviewAction} values={{ ...values, decision: "publish" }} submit="Publish course"
              confirm={review.status === "published" ? "Publish this revision? New learners get it, and current learners keep their version." : "Publish this course to the public catalog?"} />
            <ActionForm action={decideReviewAction} values={{ ...values, decision: "return" }} submit="Return to instructor" buttonClass="secondary-button">
              <TextArea label="Feedback for the instructor" name="feedback" rows={4} maxLength={2000} required />
            </ActionForm>
          </section>
        )}
      <section className="workspace-section"><h2>Recent history</h2><AuditTable items={history.items} /></section>
    </div>
  );
}
