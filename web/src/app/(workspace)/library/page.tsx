import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { loadLibrary } from "@/articles/library";
import { requireUser } from "@/auth/session";
import { ArticleRow } from "@/components/article-row";
import { SaveForm } from "@/components/reader-forms";

export const metadata: Metadata = { title: "Library" };

export default async function Library() {
  const { reading, saved } = await loadLibrary((await requireUser()).id);
  return (
    <div className="shell workspace-page">
      <h1>Library</h1>
      {!reading.length && !saved.length && <div className="empty"><p>Articles you save, or start and don’t finish, wait for you here.</p><Link href="/articles" className="text-link">Browse articles <ArrowRight size={16} aria-hidden /></Link></div>}
      {reading.length > 0 && (
        <section className="workspace-section" aria-labelledby="reading">
          <h2 id="reading">Continue reading</h2>
          <div className="article-list">{reading.map(({ article, progress }) => (
            <ArticleRow key={article.id} article={article} progress={progress}><Link className="secondary-button row-action" href={`/articles/${article.slug}/${progress.next!.slug}`}>Next: {progress.next!.title}</Link></ArticleRow>
          ))}</div>
        </section>
      )}
      {saved.length > 0 && (
        <section className="workspace-section" aria-labelledby="saved">
          <h2 id="saved">Saved</h2>
          <div className="article-list">{saved.map(({ article, progress }) => (
            <ArticleRow key={article.id} article={article} progress={progress}><div className="row-action"><SaveForm slug={article.slug} title={article.title} saved /></div></ArticleRow>
          ))}</div>
        </section>
      )}
    </div>
  );
}
