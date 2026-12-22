import type { Metadata } from "next";
import Link from "next/link";
import { getProfile, listOwnedArticles } from "@/articles/service";
import { articleLabel, handleProblem, slugify } from "@/articles/text";
import { requireUser } from "@/auth/session";
import { PublicProfileForm } from "@/components/article-forms";
import { TableScroll } from "@/components/table-scroll";

export const metadata: Metadata = { title: "Write" };

export default async function Write() {
  const user = await requireUser();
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
        <TableScroll label="Your articles">
          <table>
            <thead><tr><th scope="col">Article</th><th scope="col">Status</th><th scope="col">Topic</th></tr></thead>
            <tbody>{articles.map((article) => (
              <tr key={article.id}>
                <td><Link href={`/write/${article.id}`}>{article.title}</Link></td>
                <td>{articleLabel(article.status, article.state, article.feedback)}</td>
                <td>{article.topic}</td>
              </tr>
            ))}</tbody>
          </table>
        </TableScroll>
      ) : <p className="empty">Nothing here yet. Pick one topic you know well, and explain it a section at a time.</p>}
    </div>
  );
}
