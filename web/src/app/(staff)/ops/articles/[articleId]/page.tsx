import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getForStaff } from "@/articles/moderation";
import { plural, reasonLabels, statusLabels } from "@/articles/text";
import { ActionForm } from "@/components/action-form";
import { TextArea } from "@/components/form";
import { AuditTable } from "@/components/ops";
import { AuthorDetails, AuthorTrustForm, WholeArticle } from "@/components/staff-article";
import { isId } from "@/forms/fields";
import { requireStaff } from "@/staff/access";
import { dismissReportsAction, removeArticleAction, restoreArticleAction } from "@/staff/actions";
import { formatTime } from "@/staff/labels";
import { listAudit } from "@/staff/people";

export const metadata: Metadata = { title: "Moderate article" };

export default async function ModerateArticle({ params }: { params: Promise<{ articleId: string }> }) {
  const staff = await requireStaff("articles_moderate");
  const { articleId } = await params;
  const found = isId(articleId) ? await getForStaff(articleId) : null;
  if (!found) notFound();
  const { article, version, author, topic, sections, reports } = found;
  const own = article.authorId === staff.id && !staff.superuser;
  const seesPeople = staff.permissions.has("people_view");
  const removed = article.status === "removed";
  const history = await listAudit(1, { targetId: articleId });
  return (
    <div className="shell workspace-page">
      <Link href="/ops/reports" className="text-link"><ArrowLeft size={17} aria-hidden /> Reports</Link>
      <div>
        <h1>{version.title}</h1>
        <p className="status-line">{statusLabels[article.status]} · {topic} · {plural(sections.length, "section")} · /articles/{article.slug}</p>
      </div>
      {removed && <section className="notice notice--attention"><h2>Removed</h2><p className="preserve-lines">{article.removalReason}</p></section>}
      <section className="workspace-section" aria-labelledby="reports">
        <h2 id="reports">Open reports</h2>
        {reports.length ? (
          <ul className="row-list">{reports.map((report) => (
            <li key={report.id}><div><strong>{reasonLabels[report.reason]}</strong>{report.note && <p className="preserve-lines">{report.note}</p>}</div>
              <span>{seesPeople && <><Link href={`/ops/people/${report.reporterId}`}>{report.reporter}</Link> · </>}{formatTime(report.createdAt)}</span></li>
          ))}</ul>
        ) : <p>None.</p>}
      </section>
      {own ? <p className="notice">Someone else must decide on your own article.</p> : (
        <section className="workspace-section decision" aria-labelledby="decision-title">
          <h2 id="decision-title">Decision</h2>
          {reports.length > 0 && <ActionForm action={dismissReportsAction} values={{ articleId, reports: reports.map(({ id }) => id).join() }} submit={reports.length > 1 ? "Dismiss these reports" : "Dismiss this report"} buttonClass="secondary-button" />}
          {removed ? <ActionForm key="restore" action={restoreArticleAction} values={{ articleId }} submit="Restore article" confirm={article.removedFrom === "withdrawn" ? "Restore this article? Its author had taken it down, so readers still won’t see it." : "Restore this article? Readers can open it again at once."} /> : (
            <ActionForm key="remove" action={removeArticleAction} values={{ articleId }} submit="Remove article" buttonClass="danger-button" confirm="Remove this article? Readers lose it at once, and its author gets an email.">
              <TextArea label="Reason" name="reason" rows={3} maxLength={1000} hint="The author sees this. Name the rule, and don’t mention who reported it." required />
            </ActionForm>
          )}
        </section>
      )}
      <section className="workspace-section"><h2>Author</h2><AuthorDetails author={author} />{seesPeople && <p><Link className="inline-link" href={`/ops/people/${author.userId}`}>Open their account</Link></p>}{!own && <AuthorTrustForm author={author} />}</section>
      <WholeArticle articleId={articleId} summary={version.summary} sections={sections} />
      <section className="workspace-section"><h2>Recent history</h2><AuditTable items={history.items} /></section>
    </div>
  );
}
