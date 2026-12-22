import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { deleteSectionAction } from "@/articles/actions";
import { requireOwnedArticle } from "@/articles/page-access";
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
  const [{ content }, problems] = await Promise.all([renderArticle(database(), article.id, section.body), editable ? sectionProblems(database(), article.id, section) : []]);
  const preview = section.body ? <div className="lesson-body article-body">{content}</div> : <p>What you write shows up here as readers will see it.</p>;
  const [previous, next] = [sections[index - 1], sections[index + 1]];
  return (
    <div className="shell workspace-page">
      <nav className="section-links" aria-label="Sections">
        <Link href={`/write/${article.id}`} className="text-link"><ArrowLeft size={17} aria-hidden /> {version.title}</Link>
        <span>Section {index + 1} of {sections.length}</span>
        {previous && <Link href={`/write/${article.id}/${previous.id}`} className="text-link">Previous<span className="visually-hidden">: {previous.title}</span></Link>}
        {next && <Link href={`/write/${article.id}/${next.id}`} className="text-link">Next<span className="visually-hidden">: {next.title}</span> <ArrowRight size={17} aria-hidden /></Link>}
      </nav>
      <h1>{section.title}</h1>
      {editable ? (
        <div className="writing-layout">
          <div className="writing-pane">
            <SectionEditor key={section.id} articleId={article.id} sectionId={section.id} revision={section.revision} initial={{ title: section.title, body: section.body }}
              problems={problems.map(({ message, line }) => ({ message, line }))} startLine={Number.isInteger(line) && line > 0 ? line : undefined} />
            <ActionForm action={deleteSectionAction} values={{ articleId: article.id, sectionId: section.id }} submit="Delete section" buttonClass="danger-button" confirm={`Delete “${section.title}”? This can’t be undone.`} />
          </div>
          <section className="preview-panel" aria-labelledby="preview-title">
            <h2 id="preview-title">Preview</h2>
            {preview}
          </section>
        </div>
      ) : preview}
    </div>
  );
}
