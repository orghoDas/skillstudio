import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import {
  addSectionAction, deleteArticleDraftAction, moveSectionAction, publishAction, startUpdateAction, takeDownAction, withdrawSubmissionAction,
} from "@/articles/actions";
import { requireOwnedArticle } from "@/articles/page-access";
import { activeTopics, getProfile, problemText, publishingProblems } from "@/articles/service";
import { articleLabel, plural, readingMinutes } from "@/articles/text";
import { ActionForm } from "@/components/action-form";
import { ArticleDetailsForm } from "@/components/article-forms";
import { Contact } from "@/components/contact";
import { MoveButtons } from "@/components/move-buttons";
import { database } from "@/db/client";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await requireOwnedArticle((await params).articleId)).version.title };
}

type Props = { params: Promise<{ articleId: string }> };

export default async function EditArticle({ params }: Props) {
  const { articleId } = await params;
  const { article, version, topic, sections } = await requireOwnedArticle(articleId);
  const editable = version.state === "draft" && article.status !== "removed";
  const [profile, topics, problems] = await Promise.all([
    getProfile(article.authorId), activeTopics(), editable ? publishingProblems(database(), articleId, version, sections) : [],
  ]);
  const values = { articleId };
  const words = sections.reduce((sum, section) => sum + section.wordCount, 0);
  const [trusted, blocked] = [profile?.trust === "trusted", profile?.trust === "blocked"];
  return (
    <div className="shell workspace-page">
      <Link href="/write" className="text-link"><ArrowLeft size={17} aria-hidden /> Your articles</Link>
      <div>
        <h1>{version.title}</h1>
        <p className="status-line">{articleLabel(article.status, version.state, version.feedback)} · {topic} · {plural(sections.length, "section")} · {plural(words, "word")}{words > 0 && `, about ${plural(readingMinutes(words), "minute")}`}</p>
      </div>

      {article.status === "removed" && <section className="notice notice--attention"><h2>Removed by our staff</h2><p className="preserve-lines">{article.removalReason}</p><p>Readers can’t see this article, and it can’t be edited. Compare it with the <Link className="inline-link" href="/rules">content rules</Link>.{!blocked && " You can publish a corrected version as a new article."}</p><Contact about="Think this was a mistake?" /></section>}
      {version.state === "in_review" && (
        <section className="notice"><h2>In review</h2><p>A reviewer reads your first article before it goes live. We’ll email you when it’s decided. To change it now, withdraw it, then submit it again.</p>
          <ActionForm action={withdrawSubmissionAction} values={values} submit="Withdraw from review" buttonClass="secondary-button" /></section>
      )}
      {version.state === "draft" && version.feedback && <section className="notice notice--attention"><h2>Changes requested</h2><p className="preserve-lines">{version.feedback}</p></section>}
      {article.status === "published" && (
        <section className="notice">
          <h2>This article is live</h2>
          {version.state === "published" ? <p>To change it, start an update. Readers keep seeing this version until you publish the new one.</p> : <p>Readers see the published version until you publish this update.</p>}
          <div className="button-row">
            {version.state === "published" && <ActionForm action={startUpdateAction} values={values} submit="Start an update" />}
            <Link className="secondary-button" href={`/articles/${article.slug}`}>Read it</Link>
            <ActionForm action={takeDownAction} values={{ ...values, withdrawn: "true" }} submit="Take down" buttonClass="danger-button" confirm="Take this article down? Readers can’t open it until you put it back." />
          </div>
        </section>
      )}
      {article.status === "withdrawn" && (
        <section className="notice"><h2>You took this article down</h2><p>Readers can’t open it.</p>
          <div className="button-row">
            {!blocked && <ActionForm action={takeDownAction} values={{ ...values, withdrawn: "false" }} submit="Put it back" />}
            {version.state === "published" && <ActionForm action={startUpdateAction} values={values} submit="Start an update" buttonClass="secondary-button" />}
          </div>
        </section>
      )}

      <div className={editable ? "editor-layout" : undefined}>
        <section className="workspace-section" aria-labelledby="sections-title">
          <h2 id="sections-title">Sections</h2>
          {sections.length > 0 ? (
            <ol className="edit-rows section-rows">{sections.map((section, index) => (
              <li key={section.id}>
                <div><Link href={`/write/${articleId}/${section.id}`}>{section.title}</Link><span>{section.wordCount ? plural(section.wordCount, "word") : "Empty"}</span></div>
                {editable && <MoveButtons action={moveSectionAction} values={{ ...values, sectionId: section.id }} name={section.title} first={index === 0} last={index === sections.length - 1} />}
              </li>
            ))}</ol>
          ) : <p className="empty">Readers open one section at a time, so give each its own idea. Start with the problem you’re solving.</p>}
          {editable && (
            <ActionForm action={addSectionAction} values={values} className="add-row" submit="Add section" buttonClass="secondary-button">
              <input name="title" aria-label="New section" placeholder="Section title" maxLength={140} required />
            </ActionForm>
          )}
        </section>

        {editable && (
          <div className="workspace-section">
            {!blocked && (
              <section className="workspace-section" aria-labelledby="publish-title">
                <h2 id="publish-title">Publish</h2>
                {problems.length > 0 ? (
                  <><p>Still to do:</p><ul className="problems">{problems.map((problem) => (
                    <li key={problemText(problem)}>{problem.section ? <Link className="inline-link" href={`/write/${articleId}/${problem.section.id}${problem.line ? `?line=${problem.line}` : ""}`}>{problemText(problem)}</Link> : problemText(problem)}</li>
                  ))}</ul></>
                ) : <p>{trusted ? "Everything is ready. Your article goes live at once." : "Everything is ready. A reviewer reads your first article. After it’s approved, you publish on your own."}</p>}
                <p>Your article must follow the <Link className="inline-link" href="/rules">content rules</Link>.</p>
                {sections.length > 0 && <Link className="text-link" href={`/write/${articleId}/preview`}>Preview the whole article</Link>}
                <ActionForm action={publishAction} values={values} submit={trusted ? article.status === "draft" ? "Publish" : "Publish update" : "Submit for review"} disabled={problems.length > 0} />
              </section>
            )}
            <section className="workspace-section">
              <h2>Details</h2>
              <ArticleDetailsForm articleId={articleId} article={{ ...version, slug: article.slug }} addressFixed={article.status !== "draft"}
                topics={topics.some(({ id }) => id === version.topicId) ? topics : [{ id: version.topicId, name: topic }, ...topics]} />
            </section>
          </div>
        )}
      </div>
      {editable && <div className="delete-row">
            <ActionForm action={deleteArticleDraftAction} values={values} submit={article.status === "draft" ? "Delete article" : "Delete update"} buttonClass="danger-button"
              confirm={article.status === "draft" ? "Delete this article and all its sections? This can’t be undone." : "Delete this update? The published version stays as it is."} />
      </div>}
    </div>
  );
}
