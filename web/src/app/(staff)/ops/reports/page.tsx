import type { Metadata } from "next";
import Link from "next/link";
import type { SearchParams } from "@/articles/filters";
import { findForStaff, listReported } from "@/articles/moderation";
import { plural, statusLabels } from "@/articles/text";
import { OpsNav } from "@/components/ops";
import { TableScroll } from "@/components/table-scroll";
import { requireStaff } from "@/staff/access";
import { formatTime } from "@/staff/labels";

export const metadata: Metadata = { title: "Reports" };

export default async function Reports({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const staff = await requireStaff("articles_moderate");
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.replaceAll("\0", "").trim().slice(0, 100) : "";
  const [reported, found] = await Promise.all([listReported(), query ? findForStaff(query) : null]);
  return (
    <div className="shell workspace-page">
      <OpsNav permissions={staff.permissions} />
      <h1>Reports</h1>
      {reported.length ? (
        <TableScroll label="Reported articles"><table>
          <thead><tr><th scope="col">Article</th><th scope="col">Author</th><th scope="col">Reports</th><th scope="col">Waiting since</th></tr></thead>
          <tbody>{reported.map((article) => (
            <tr key={article.id}><td><Link href={`/ops/articles/${article.id}`}>{article.title}</Link></td><td>{article.author}</td><td>{article.reports}</td><td className="number">{article.first && formatTime(article.first)}</td></tr>
          ))}</tbody>
        </table></TableScroll>
      ) : <p className="empty">No reports are waiting.</p>}
      <section className="workspace-section" aria-labelledby="find">
        <h2 id="find">Find any article</h2>
        <form action="/ops/reports" role="search" className="add-row">
          <input type="search" name="q" aria-label="Search by title, address or author" placeholder="Title, address or author" defaultValue={query} maxLength={100} />
          <button className="secondary-button">Search</button>
        </form>
        {found && <p>{plural(found.length, "article")} matching “{query}”</p>}
        {found && found.length > 0 && (
          <TableScroll label="Articles found"><table>
            <thead><tr><th scope="col">Article</th><th scope="col">Author</th><th scope="col">Status</th></tr></thead>
            <tbody>{found.map((article) => <tr key={article.id}><td><Link href={`/ops/articles/${article.id}`}>{article.title}</Link></td><td>{article.author}</td><td>{statusLabels[article.status]}</td></tr>)}</tbody>
          </table></TableScroll>
        )}
      </section>
    </div>
  );
}
