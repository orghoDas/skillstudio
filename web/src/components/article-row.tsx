import Link from "next/link";
import type { Progress } from "@/articles/library";
import type { Match, PublicArticle } from "@/articles/public";
import { formatDate, plural, articleMinutes } from "@/articles/text";
import { ArticleMap, describeArticle } from "./article-map";

type Props = {
  article: PublicArticle;
  progress?: Progress;
  /** Shows when it last changed instead of when it came out. */
  updated?: boolean;
  /** Where a search found its words. */
  match?: Match;
  /** What the page already says about every article on it. */
  without?: "author" | "topic";
  children?: React.ReactNode;
};

export function ArticleRow({ article, progress, updated, match, without, children }: Props) {
  const date = updated ? article.updated : article.published;
  const here = `/articles/${article.slug}`;
  return (
    <article className="article-row">
      <ArticleMap sections={article.sections} read={progress?.done ? progress.read : undefined} />
      <div>
        <h3><Link href={here}>{article.title}</Link></h3>
        <p>{article.summary}</p>
        {match && (
          <p className="article-match">
            {article.sections.length > 1 && <>In <Link className="inline-link" href={`${here}/${match.slug}`}>{match.title}</Link>: </>}
            {match.excerpt.map((part, index) => index % 2 ? <mark key={index}>{part}</mark> : part)}
          </p>
        )}
        <p className="article-contents">{without !== "author" && <>{article.author} · </>}{progress?.done ? `${progress.done} of ${plural(article.sections.length, "section")} read` : describeArticle(article.sections)}</p>
        {children}
      </div>
      <ul className="article-facts">
        {without !== "topic" && <li><Link href={`/topics/${article.topicSlug}`}>{article.topic}</Link></li>}
        <li>{articleMinutes(article.sections)} min</li>
        <li><time dateTime={date.toISOString()}>{updated && "Updated "}{formatDate(date)}</time></li>
      </ul>
    </article>
  );
}
