import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, ChevronRight, Plus, Trash2 } from "lucide-react";
import { addSectionAction, deleteSectionAction } from "@/articles/actions";
import { requireOwnedArticle } from "@/articles/page-access";
import { newSection } from "@/articles/text";
import { sectionProblems } from "@/articles/service";
import { ActionForm } from "@/components/action-form";
import { SectionEditor } from "@/components/section-editor";
import { renderArticle } from "@/content/article-content";
import { database } from "@/db/client";

type Props = { params: Promise<{ articleId: string; sectionId: string }>; searchParams: Promise<{ line?: string | string[] }> };

async function load({ params }: Props) {
  const { articleId, sectionId } = await params;
  const owned = await requireOwnedArticle(articleId);
  const index = owned.sections.findIndex((section) => section.id === sectionId);
  if (index < 0) notFound();
  return { ...owned, index, section: owned.sections[index] };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return { title: (await load(props)).section.title };
}

export default async function EditSection(props: Props) {
  const { article, version, sections, section, index } = await load(props);
  const editable = version.state === "draft" && article.status !== "removed";
  const line = Number((await props.searchParams).line);
  const [{ content, lines }, problems] = await Promise.all([renderArticle(database(), article.id, section.body), editable ? sectionProblems(database(), article.id, section) : []]);
  const preview = section.body ? <div className="prose article-body">{content}</div> : <p>What you write shows up here as readers will see it.</p>;
  const [previous, next] = [sections[index - 1], sections[index + 1]];
  const values = { articleId: article.id };
  return (
    <div className={editable ? "writing-layout" : "shell workspace-page"}>
      <div className="writing-top">
        <nav className="section-links" aria-label="Sections">
          <Link href={`/write/${article.id}`} className="text-link"><ArrowLeft size={17} aria-hidden /> {version.title}</Link>
          <span>Section {index + 1} of {sections.length}</span>
          {previous && <Link href={`/write/${article.id}/${previous.id}`} className="text-link">Previous<span className="visually-hidden">: {previous.title}</span></Link>}
          {next && <Link href={`/write/${article.id}/${next.id}`} className="text-link">Next<span className="visually-hidden">: {next.title}</span> <ArrowRight size={17} aria-hidden /></Link>}
        </nav>
        {editable && <>
          <ActionForm action={addSectionAction} values={{ ...values, title: newSection }} className="inline-form" submit={<><Plus size={16} aria-hidden /> Add section</>} buttonClass="secondary-button" />
          <ActionForm action={deleteSectionAction} values={{ ...values, sectionId: section.id }} className="inline-form" submit={<Trash2 size={17} aria-hidden />} label="Delete section" buttonClass="icon-button" confirm={`Delete “${section.title}”? This can’t be undone.`} />
        </>}
      </div>
      <h1 className={editable ? "visually-hidden" : undefined}>{section.title}</h1>
      {editable && version.feedback && (
        <details className="feedback" open><summary><ChevronRight size={16} aria-hidden /> Changes requested by the reviewer</summary><p className="preserve-lines">{version.feedback}</p></details>
      )}
      {editable ? (
        <SectionEditor key={section.id} articleId={article.id} sectionId={section.id} revision={section.revision} initial={{ title: section.title, body: section.body }} preview={preview} lines={lines} place={`Section ${index + 1} of ${sections.length}`}
          problems={problems.map(({ message, line }) => ({ message, line }))} startLine={Number.isInteger(line) && line > 0 ? line : undefined} />
      ) : preview}
    </div>
  );
}
