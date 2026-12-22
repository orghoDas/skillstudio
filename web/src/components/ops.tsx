import Link from "next/link";
import { CurrentLink } from "./current-link";
import { auditLabels, type AuditAction } from "@/audit/record";
import { formatCode } from "@/certificates/code";
import { TableScroll } from "@/components/table-scroll";
import type { Permission } from "@/staff/permissions";
import { formatTime, permissionLabels, roleLabels } from "@/staff/labels";
import type { listAudit } from "@/staff/people";

export function OpsNav({ permissions }: { permissions: ReadonlySet<Permission> }) {
  return (
    <nav className="ops-nav" aria-label="Operations">
      {permissions.has("reviews_view") && <CurrentLink section href="/ops/reviews">Course reviews</CurrentLink>}
      {permissions.has("people_view") && <CurrentLink section href="/ops/people">People</CurrentLink>}
      {permissions.has("certificates_manage") && <CurrentLink section href="/ops/certificates">Certificates</CurrentLink>}
      {permissions.has("audit_view") && <CurrentLink section href="/ops/audit">Audit history</CurrentLink>}
    </nav>
  );
}

export function Pages({ page, pageCount, href }: { page: number; pageCount: number; href: (page: number) => string }) {
  if (pageCount < 2) return null;
  return (
    <nav aria-label="Pages" className="pagination">
      {page > 1 && <Link href={href(page - 1)}>Previous</Link>}
      <span>Page {page} of {pageCount}</span>
      {page < pageCount && <Link href={href(page + 1)}>Next</Link>}
    </nav>
  );
}

type Detail = Awaited<ReturnType<typeof listAudit>>["items"][number]["detail"];

const describe = (value: Detail[string]) => Array.isArray(value)
  ? value.map((item) => permissionLabels[item as Permission] ?? item).join(", ") || "None"
  : String(roleLabels[value as keyof typeof roleLabels] ?? value);

function describeDetail({ from, to, version, remaining, feedback, code, reason }: Detail) {
  if (from !== undefined && to !== undefined) return `${describe(from)} → ${describe(to)}`;
  if (remaining !== undefined) return `${remaining} codes left`;
  if (code !== undefined) return [formatCode(String(code)), reason].filter(Boolean).join(": ");
  if (reason !== undefined) return String(reason);
  return [version !== undefined && `Version ${version}`, feedback].filter(Boolean).join(": ");
}

/** Leave out the target column on a page that is already about one person or course. */
export function AuditTable({ items, showTarget }: { items: Awaited<ReturnType<typeof listAudit>>["items"]; showTarget?: boolean }) {
  if (!items.length) return <p className="empty">Nothing recorded yet.</p>;
  return (
    <TableScroll label="Audit events">
      <table>
        <thead><tr><th scope="col">When</th><th scope="col">Who</th><th scope="col">Action</th>{showTarget && <th scope="col">On</th>}<th scope="col">Details</th></tr></thead>
        <tbody>{items.map((event) => (
          <tr key={event.id}>
            <td className="number">{formatTime(event.createdAt)}</td>
            <td>{event.actor ?? "Setup command"}</td>
            <td>{auditLabels[event.action as AuditAction] ?? event.action}</td>
            {showTarget && <td>{event.person ?? event.course ?? "Deleted course"}</td>}
            <td>{describeDetail(event.detail)}</td>
          </tr>
        ))}</tbody>
      </table>
    </TableScroll>
  );
}

export const pageNumber = (value: unknown) => typeof value === "string" && /^[1-9]\d{0,5}$/.test(value) ? Number(value) : 1;
