import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getAuthor } from "@/articles/public";
import { plural } from "@/articles/text";
import { ArticleRow } from "@/components/article-row";
import { StructuredData } from "@/components/structured-data";

type Props = { params: Promise<{ handle: string }> };
const load = cache(getAuthor);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const author = await load((await params).handle);
  return author ? { title: author.name, description: author.bio || `Articles by ${author.name} on SkillStudio.`, alternates: { canonical: `/authors/${author.handle}` } } : { title: "Page unavailable" };
}

export default async function AuthorPage({ params }: Props) {
  const { handle, name, bio, website, articles } = await load((await params).handle) ?? notFound();
  return (
    <div className="shell list-page">
      <StructuredData data={{ "@type": "ProfilePage", mainEntity: { "@type": "Person", name, description: bio || undefined, url: new URL(`/authors/${handle}`, process.env.BETTER_AUTH_URL) } }} />
      <h1>{name}</h1>
      {bio && <p className="article-lead preserve-lines">{bio}</p>}
      {website && <p><a className="inline-link" href={website} rel="noopener noreferrer nofollow ugc" target="_blank">{new URL(website).host}</a></p>}
      <section aria-labelledby="by-author" className="results">
        <h2 id="by-author">{plural(articles.length, "article")}</h2>
        <div className="article-list">{articles.map((article) => <ArticleRow key={article.id} article={article} without="author" />)}</div>
      </section>
    </div>
  );
}
