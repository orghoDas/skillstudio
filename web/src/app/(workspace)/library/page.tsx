import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { loadLibrary } from "@/articles/library";
import { requireUser } from "@/auth/session";
import { ArticleRow } from "@/components/article-row";
import { RemoveSavedForm } from "@/components/reader-forms";

export const metadata: Metadata = { title: "Library" };

export default async function Library() {
  const { reading, finished, saved } = await loadLibrary((await requireUser()).id);
  return (
    <div className="shell workspace-page">
      <h1>Library</h1>
      {!reading.length && !finished.length && !saved.length && <div className="empty"><p>Articles you save or start reading are kept here.</p><Link href="/articles" className="text-link">Browse articles <ArrowRight size={16} aria-hidden /></Link></div>}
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
            <ArticleRow key={article.id} article={article} progress={progress}><RemoveSavedForm slug={article.slug} title={article.title} /></ArticleRow>
          ))}</div>
        </section>
      )}
      {finished.length > 0 && (
        <section className="workspace-section" aria-labelledby="finished">
          <h2 id="finished">Finished</h2>
          <div className="article-list">{finished.map(({ article, progress }) => <ArticleRow key={article.id} article={article} progress={progress} />)}</div>
        </section>
      )}
    </div>
  );
}
