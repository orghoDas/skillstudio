import type { Metadata } from "next";
import Link from "next/link";
import type { SearchParams } from "@/catalog/filters";
import { formatCode } from "@/certificates/code";
import { searchCertificates } from "@/certificates/service";
import { OpsNav, pageNumber, Pages } from "@/components/ops";
import { TableScroll } from "@/components/table-scroll";
import { requireStaff } from "@/staff/access";
import { formatTime } from "@/staff/labels";

export const metadata: Metadata = { title: "Certificates" };

export default async function OpsCertificates({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const staff = await requireStaff("certificates_manage");
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.replaceAll("\0", "").trim().slice(0, 100) : "";
  const { items, total, page, pageCount } = await searchCertificates(query, pageNumber(params.page));
  return (
    <div className="shell workspace-page">
      <OpsNav permissions={staff.permissions} />
      <h1>Certificates</h1>
      <form action="/ops/certificates" role="search" className="add-row">
        <input type="search" name="q" aria-label="Search by code, name, email or course" placeholder="Code, name, email or course" defaultValue={query} maxLength={100} />
        <button className="secondary-button">Search</button>
      </form>
      <p>{total} {total === 1 ? "certificate" : "certificates"}</p>
      {items.length > 0 && (
        <TableScroll label="Certificates"><table>
          <thead><tr><th scope="col">Code</th><th scope="col">Learner</th><th scope="col">Course</th><th scope="col">Issued</th><th scope="col">Status</th></tr></thead>
          <tbody>{items.map((item) => (
            <tr key={item.id}><td className="number"><Link href={`/ops/certificates/${item.id}`}>{formatCode(item.code)}</Link></td><td>{item.learnerName}</td><td>{item.courseTitle}</td><td className="number">{formatTime(item.issuedAt)}</td><td>{item.revokedAt ? "Revoked" : item.status === "completed" ? "Valid" : "Enrollment canceled"}</td></tr>
          ))}</tbody>
        </table></TableScroll>
      )}
      {!items.length && query && <div className="empty"><p>No certificates match “{query}”.</p><Link href="/ops/certificates" className="text-link">Clear search</Link></div>}
      <Pages page={page} pageCount={pageCount} href={(value) => `/ops/certificates?${new URLSearchParams({ ...(query && { q: query }), page: String(value) })}`} />
    </div>
  );
}
