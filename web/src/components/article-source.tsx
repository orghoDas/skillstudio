import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { PublicArticle } from "@/articles/public";
import { formatDate, articleMinutes } from "@/articles/text";
import { describeArticle } from "./article-map";

/** What an article is, written the way code would declare it. */
export function ArticleSource({ article, linked, heading: Heading = "h2" }: { article: PublicArticle; linked?: boolean; heading?: "h1" | "h2" }) {
  const edited = article.updated.getTime() !== article.published.getTime();
  const rows: [string, React.ReactNode][] = [
    ["author", <Link key="author" href={`/authors/${article.handle}`}>{article.author}</Link>],
    ["topic", <Link key="topic" href={`/topics/${article.topicSlug}`}>{article.topic}</Link>],
    ["length", `${articleMinutes(article.sections)} min`],
    ["inside", describeArticle(article.sections)],
    ["published", <time key="published" dateTime={article.published.toISOString()}>{formatDate(article.published)}</time>],
    ["updated", edited && <time key="updated" dateTime={article.updated.toISOString()}>{formatDate(article.updated)}</time>],
  ];
  return (
    <div className="source">
      <Heading className="line"><span className="keyword" aria-hidden>article </span>{linked ? <Link href={`/articles/${article.slug}`}>{article.title}</Link> : article.title}<span className="punctuation" aria-hidden>{" {"}</span></Heading>
      <p className="line source-summary">{article.summary}</p>
      <dl>{rows.map(([name, value]) => value && <div key={name} className="line"><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
      <p className="line punctuation" aria-hidden>{"}"}</p>
      {linked && <Link className="primary-button" href={article.sections.length > 1 ? `/articles/${article.slug}/${article.sections[0].slug}` : `/articles/${article.slug}`}>Start reading <ArrowRight size={16} aria-hidden /></Link>}
    </div>
  );
}
