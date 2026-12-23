import type { Metadata } from "next";
import Link from "next/link";
import { getProfile, listOwnedArticles } from "@/articles/service";
import { articleLabel, formatDate, handleProblem, plural, slugify } from "@/articles/text";
import { currentUser } from "@/auth/session";
import { PublicProfileForm } from "@/components/article-forms";
import { ArticleMap } from "@/components/article-map";

export const metadata: Metadata = { title: "Write" };

/** What writing here involves, for someone who isn't signed in. */
function Invitation() {
  return (
    <div className="shell workspace-page form-page">
      <h1>Teach something you know</h1>
      <p>Pick one topic and explain it a section at a time, with diagrams, code and math. It’s free, and anyone with a verified email can write.</p>
      <ol className="steps">
        <li><strong>Sign in and set up your author page.</strong> Your articles carry your name and link to it.</li>
        <li><strong>Write in sections.</strong> You type Markdown, it saves as you go, and the preview shows what readers will see.</li>
        <li><strong>Submit your first article.</strong> A reviewer reads it against the <Link className="inline-link" href="/rules">content rules</Link> and publishes it, or tells you what to change.</li>
        <li><strong>After that, publish on your own.</strong> You can update an article or take it down at any time.</li>
      </ol>
      <div className="button-row"><Link className="primary-button" href="/sign-up?next=/write">Create an account</Link><Link className="secondary-button" href="/sign-in?next=/write">Sign in</Link></div>
    </div>
  );
}

export default async function Write() {
  const user = await currentUser();
  if (!user) return <Invitation />;
  const profile = await getProfile(user.id);
  if (!profile) {
    const handle = slugify(user.name, "").slice(0, 30).replace(/-+$/, "");
    return (
      <div className="shell workspace-page form-page">
        <h1>Set up your profile</h1>
        <p>Articles carry your name and link to your page. Everyone can see what you write here.</p>
        <PublicProfileForm submit="Save and start writing" profile={{ handle: handleProblem(handle) ? "" : handle, publicName: user.name.slice(0, 80), bio: "", website: null }} />
      </div>
    );
  }
  const articles = await listOwnedArticles(user.id);
  return (
    <div className="shell workspace-page">
      <div className="page-title"><h1>Your articles</h1>{profile.trust !== "blocked" && <Link className="primary-button" href="/write/new">New article</Link>}</div>
      {profile.trust === "blocked" && <p className="notice notice--attention">Our staff have stopped this account from publishing. You can still take your articles down.</p>}
      {articles.length ? (
        <div className="article-list">{articles.map((article) => (
          <article key={article.id} className="article-row">
            <ArticleMap sections={article.sections} />
            <div>
              <h2><Link href={`/write/${article.id}`}>{article.title}</Link></h2>
              <p>{articleLabel(article.status, article.state, article.feedback)}</p>
            </div>
            <ul className="article-facts">
              <li>{article.topic}</li>
              <li>{plural(article.sections.length, "section")}</li>
              <li><time dateTime={article.edited.toISOString()}>Edited {formatDate(article.edited)}</time></li>
            </ul>
          </article>
        ))}</div>
      ) : <p className="empty">Nothing here yet. Pick one topic you know well, and explain it a section at a time.</p>}
    </div>
  );
}
