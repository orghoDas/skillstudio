import type { PublicArticle } from "@/articles/public";
import { ArticleRow } from "./article-row";

/** What to read after an article. Says so when it has just been finished. */
export function ReadNext({ articles, finished }: { articles: PublicArticle[]; finished?: boolean }) {
  if (!finished && !articles.length) return null;
  return (
    <section id="finished" className={finished ? "read-next read-next--finished" : "read-next"} aria-labelledby="read-next">
      <h2 id="read-next">{finished ? "You finished this article" : "Read next"}</h2>
      {finished && <p>{articles.length ? "It’s in your library under Finished. Here’s what to read next." : "It’s in your library under Finished."}</p>}
      {articles.length > 0 && <div className="article-list">{articles.map((article) => <ArticleRow key={article.id} article={article} />)}</div>}
    </section>
  );
}
