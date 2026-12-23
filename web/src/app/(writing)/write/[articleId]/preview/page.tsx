import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireOwnedArticle } from "@/articles/page-access";
import { ArticleMap } from "@/components/article-map";
import { WholeArticle } from "@/components/staff-article";

export const metadata: Metadata = { title: "Preview" };

/** The whole article as readers will see it, before it goes to review or live. */
export default async function PreviewArticle({ params }: { params: Promise<{ articleId: string }> }) {
  const { article, version, topic, sections } = await requireOwnedArticle((await params).articleId);
  return (
    <div className="shell workspace-page">
      <Link href={`/write/${article.id}`} className="text-link"><ArrowLeft size={17} aria-hidden /> Back to editing</Link>
      <div>
        <h1>{version.title}</h1>
        <p className="status-line">{topic} · Only you can see this preview. Readers open one section at a time.</p>
      </div>
      <div className="preview-map"><ArticleMap sections={sections} /></div>
      <WholeArticle articleId={article.id} summary={version.summary} sections={sections} />
    </div>
  );
}
