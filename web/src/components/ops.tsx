import Link from "next/link";
import { CurrentLink } from "./current-link";
import { auditLabels, type AuditAction } from "@/audit/record";
import { countWaiting } from "@/articles/moderation";
import { plural, trustLabels } from "@/articles/text";
import { StaffTable } from "@/components/staff-table";
import type { Permission } from "@/staff/permissions";
import { formatTime, permissionLabels, roleLabels } from "@/staff/labels";
import type { listAudit } from "@/staff/people";

export const opsPages: { href: string; name: string; permission: Permission }[] = [
  { href: "/ops/reviews", name: "Reviews", permission: "reviews_view" },
  { href: "/ops/reports", name: "Reports", permission: "articles_moderate" },
  { href: "/ops/topics", name: "Topics", permission: "topics_manage" },
  { href: "/ops/people", name: "People", permission: "people_view" },
  { href: "/ops/audit", name: "Audit history", permission: "audit_view" },
];

export async function OpsNav({ permissions }: { permissions: ReadonlySet<Permission> }) {
  const waiting = await countWaiting();
  const counts: Record<string, number> = { "/ops/reviews": waiting.reviews, "/ops/reports": waiting.reports };
  return (
    <nav className="ops-nav" aria-label="Operations">
      {opsPages.filter(({ permission }) => permissions.has(permission)).map(({ href, name }) => (
        <CurrentLink key={href} section below={href === "/ops/reports" ? "/ops/articles" : undefined} href={href}>{name}{counts[href] > 0 && <span className="count">{counts[href]}<span className="visually-hidden"> waiting</span></span>}</CurrentLink>
      ))}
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
  : String(roleLabels[value as keyof typeof roleLabels] ?? trustLabels[value as keyof typeof trustLabels] ?? value);

function describeDetail({ from, to, version, remaining, feedback, reason, name, count }: Detail) {
  if (from !== undefined && to !== undefined) return `${describe(from)} → ${describe(to)}`;
  if (remaining !== undefined) return `${remaining} codes left`;
  if (count !== undefined) return plural(Number(count), "report");
  if (reason !== undefined || name !== undefined) return String(reason ?? name);
  return [version !== undefined && `Version ${version}`, feedback].filter(Boolean).join(": ");
}

/** Leave out the target column on a page that is already about one person or article. */
export function AuditTable({ items, showTarget }: { items: Awaited<ReturnType<typeof listAudit>>["items"]; showTarget?: boolean }) {
  if (!items.length) return <p className="empty">Nothing recorded yet.</p>;
  return (
    <StaffTable label="Audit events" columns={["When", "Who", "Action", ...(showTarget ? ["On"] : []), "Details"]} rows={items.map((event) => ({ key: event.id, cells: [
      <span key="time" className="number">{formatTime(event.createdAt)}</span>, event.actor ?? "Setup command", auditLabels[event.action as AuditAction] ?? event.action,
      ...(showTarget ? [event.person ?? event.article ?? event.topic ?? "Deleted article"] : []), describeDetail(event.detail),
    ] }))} />
  );
}

export const pageNumber = (value: unknown) => typeof value === "string" && /^[1-9]\d{0,5}$/.test(value) ? Number(value) : 1;
