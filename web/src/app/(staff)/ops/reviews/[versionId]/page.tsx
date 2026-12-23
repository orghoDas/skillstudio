import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ArrowLeft } from "lucide-react";
import { articleChanges } from "@/articles/changes";
import { getReview } from "@/articles/service";
import { plural } from "@/articles/text";
import { ActionForm } from "@/components/action-form";
import { TextArea } from "@/components/form";
import { AuditTable, OpsNav } from "@/components/ops";
import { AuthorDetails, Changes, WholeArticle } from "@/components/staff-article";
import { isId } from "@/forms/fields";
import { requireStaff } from "@/staff/access";
import { decideReviewAction } from "@/staff/actions";
import { reviewDraft } from "@/staff/labels";
import { listAudit } from "@/staff/people";

type Props = { params: Promise<{ versionId: string }> };

const load = cache(async (versionId: string) => {
  const staff = await requireStaff("reviews_view");
  const review = isId(versionId) ? await getReview(versionId) : null;
  return review?.version.submittedAt ? { staff, review } : notFound();
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Review: ${(await load((await params).versionId)).review.version.title}` };
}

export default async function Review({ params }: Props) {
  const { versionId } = await params;
  const { staff, review } = await load(versionId);
  const { article, author, version, sections, before } = review;
  const own = article.authorId === staff.id && !staff.superuser;
  const values = { versionId, submittedAt: version.submittedAt!.toISOString() };
  const words = sections.reduce((sum, section) => sum + section.wordCount, 0);
  const history = await listAudit(1, { targetId: article.id });
  return (
    <div className="shell workspace-page">
      <OpsNav permissions={staff.permissions} />
      <Link href="/ops/reviews" className="text-link"><ArrowLeft size={17} aria-hidden /> Reviews</Link>
      <div>
        <h1>{version.title}</h1>
        <p className="status-line">{review.topic} · {plural(sections.length, "section")} · {plural(words, "word")} · Version {version.number} · /articles/{article.slug}</p>
        <a className="text-link to-decision" href="#decision">Go to the decision</a>
      </div>
      <div className="review-layout">
      <div className="review-text">
      <section className="workspace-section"><h2>Author</h2><AuthorDetails author={author} /></section>
      {before && (
        <section className="workspace-section" aria-labelledby="changes">
          <h2 id="changes">{before.kind === "returned" ? "What changed since it was returned" : "What changed since it was published"}</h2>
          <Changes changes={articleChanges(before, { title: version.title, summary: version.summary, sections })} />
        </section>
      )}
      <WholeArticle articleId={article.id} summary={version.summary} sections={sections} />
      </div>
      <div id="decision" className="review-decision" tabIndex={-1}>
      {!staff.permissions.has("reviews_decide") ? <p className="notice">You can read reviews but not decide them.</p>
        : own ? <p className="notice">Another reviewer must decide on your own article.</p>
        : (
          <section className="workspace-section decision" aria-labelledby="decision-title">
            <h2 id="decision-title">Decision</h2>
            <p>Check it against the <Link className="inline-link" href="/rules">content rules</Link>. The author gets an email either way.</p>
            <ActionForm action={decideReviewAction} values={{ ...values, decision: "publish" }} submit="Publish article"
              confirm={author.trust === "new" ? "Publish this article? Its author can then publish on their own." : "Publish this article?"} />
            <ActionForm guard draft={reviewDraft(staff.id, versionId, version.submittedAt!)} action={decideReviewAction} values={{ ...values, decision: "return" }} submit="Return to author" buttonClass="secondary-button">
              <TextArea label="Feedback for the author" name="feedback" rows={4} maxLength={2000} required />
            </ActionForm>
          </section>
        )}
      </div>
      </div>
      <section className="workspace-section"><h2>Recent history</h2><AuditTable items={history.items} /></section>
    </div>
  );
}
