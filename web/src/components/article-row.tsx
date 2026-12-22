import Link from "next/link";
import type { Progress } from "@/articles/library";
import type { PublicArticle } from "@/articles/public";
import { formatDate, plural, readingMinutes } from "@/articles/text";
import { ArticleMap, describeArticle } from "./article-map";

export function ArticleRow({ article, progress, updated, children }: { article: PublicArticle; progress?: Progress; /** Shows when it last changed instead of when it came out. */ updated?: boolean; children?: React.ReactNode }) {
  const date = updated ? article.updated : article.published;
  return (
    <article className="article-row">
      <ArticleMap sections={article.sections} read={progress?.done ? progress.read : undefined} />
      <div>
        <h3><Link href={`/articles/${article.slug}`}>{article.title}</Link></h3>
        <p>{article.summary}</p>
        <p className="article-contents">{article.author} · {progress?.done ? `${progress.done} of ${plural(article.sections.length, "section")} read` : describeArticle(article.sections)}</p>
        {children}
      </div>
      <ul className="article-facts">
        <li>{article.topic}</li>
        <li>{readingMinutes(article.words)} min</li>
        <li><time dateTime={date.toISOString()}>{updated && "Updated "}{formatDate(date)}</time></li>
      </ul>
    </article>
  );
}
