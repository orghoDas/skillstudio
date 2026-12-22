import type { Metadata } from "next";
import Link from "next/link";
import type { SearchParams } from "@/articles/filters";
import { OpsNav, pageNumber, Pages } from "@/components/ops";
import { TableScroll } from "@/components/table-scroll";
import { requireStaff } from "@/staff/access";
import { roleLabels } from "@/staff/labels";
import { listPeople } from "@/staff/people";

export const metadata: Metadata = { title: "People" };

export default async function People({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const staff = await requireStaff("people_view");
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.replaceAll("\0", "").trim().slice(0, 100) : "";
  const { items, total, page, pageCount } = await listPeople(query, pageNumber(params.page));
  return (
    <div className="shell workspace-page">
      <OpsNav permissions={staff.permissions} />
      <h1>People</h1>
      <form action="/ops/people" role="search" className="add-row">
        <input type="search" name="q" aria-label="Search by name or email" placeholder="Name or email" defaultValue={query} maxLength={100} />
        <button className="secondary-button">Search</button>
      </form>
      <p>{total} {total === 1 ? "person" : "people"}</p>
      {items.length > 0 && (
        <TableScroll label="People"><table>
          <thead><tr><th scope="col">Email</th><th scope="col">Name</th><th scope="col">Role</th></tr></thead>
          <tbody>{items.map((person) => (
            <tr key={person.id}><td><Link href={`/ops/people/${person.id}`}>{person.email}</Link></td><td>{person.name}</td><td>{roleLabels[person.role]}{person.disabledAt && ", deactivated"}</td></tr>
          ))}</tbody>
        </table></TableScroll>
      )}
      {!items.length && query && <div className="empty"><p>No people match “{query}”.</p><Link href="/ops/people" className="text-link">Clear search</Link></div>}
      <Pages page={page} pageCount={pageCount} href={(value) => `/ops/people?${new URLSearchParams({ ...(query && { q: query }), page: String(value) })}`} />
    </div>
  );
}
