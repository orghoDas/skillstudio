import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import type { SearchParams } from "@/articles/filters";
import { findForStaff, getDecided, listReported } from "@/articles/moderation";
import { plural, reasonLabels, statusLabels } from "@/articles/text";
import { OpsNav } from "@/components/ops";
import { StaffTable } from "@/components/staff-table";
import { isId } from "@/forms/fields";
import { requireStaff } from "@/staff/access";
import { formatTime } from "@/staff/labels";

export const metadata: Metadata = { title: "Reports" };

export default async function Reports({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const staff = await requireStaff("articles_moderate");
  const { q, dismissed } = await searchParams;
  const query = typeof q === "string" ? q.replaceAll("\0", "").trim().slice(0, 100) : "";
  const [reported, found, done] = await Promise.all([listReported(), query ? findForStaff(query) : null, isId(dismissed) ? getDecided(dismissed) : null]);
  return (
    <div className="shell workspace-page">
      <OpsNav permissions={staff.permissions} />
      <h1>Reports</h1>
      {done && <p className="form-message" role="status"><Check size={18} aria-hidden /> <span>Reports on “{done.title}” dismissed. The article stays as it is.</span></p>}
      {reported.length ? (
        <StaffTable label="Reported articles" columns={["Article", "Author", "Reasons", "Reports", "Waiting since"]} rows={reported.map((article) => ({ key: article.id, cells: [
          <Link key="link" href={`/ops/articles/${article.id}`}>{article.title}</Link>, article.author, article.reasons.map((reason) => reasonLabels[reason]).join(", "), article.reports,
          <span key="time" className="number">{article.first && formatTime(article.first)}</span>,
        ] }))} />
      ) : <p className="empty">No reports are waiting.</p>}
      <section className="workspace-section" aria-labelledby="find">
        <h2 id="find">Find any article</h2>
        <form action="/ops/reports" role="search" className="add-row">
          <input type="search" name="q" aria-label="Search by title, address or author" placeholder="Title, address or author" defaultValue={query} maxLength={100} />
          <button className="secondary-button">Search</button>
        </form>
        {found && <p>{plural(found.length, "article")} matching “{query}”</p>}
        {found && found.length > 0 && (
          <StaffTable label="Articles found" columns={["Article", "Author", "Status"]} rows={found.map((article) => ({ key: article.id, cells: [
            <Link key="link" href={`/ops/articles/${article.id}`}>{article.title}</Link>, article.author, statusLabels[article.status],
          ] }))} />
        )}
      </section>
    </div>
  );
}
