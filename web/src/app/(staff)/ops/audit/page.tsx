import type { Metadata } from "next";
import Link from "next/link";
import { auditLabels, type AuditAction } from "@/audit/record";
import type { SearchParams } from "@/articles/filters";
import { Field, Select } from "@/components/form";
import { AuditTable, OpsNav, pageNumber, Pages } from "@/components/ops";
import { requireStaff } from "@/staff/access";
import { listAudit } from "@/staff/people";

export const metadata: Metadata = { title: "Audit history" };

const one = (value: SearchParams[string]) => typeof value === "string" ? value.replaceAll("\0", "").trim().slice(0, 100) : "";

/** Midnight UTC at the start of a day, or undefined if the date isn't real. */
function day(value: string, plusDays = 0) {
  const date = new Date(`${value}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(date.getTime()) || !date.toISOString().startsWith(value)) return undefined;
  date.setUTCDate(date.getUTCDate() + plusDays);
  return date;
}

export default async function Audit({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const staff = await requireStaff("audit_view");
  const params = await searchParams;
  const values = { q: one(params.q), action: one(params.action), from: one(params.from), to: one(params.to) };
  const filtered = Object.values(values).some(Boolean);
  const { items, total, page, pageCount } = await listAudit(pageNumber(params.page), {
    query: values.q, action: Object.hasOwn(auditLabels, values.action) ? values.action as AuditAction : undefined,
    from: day(values.from), before: day(values.to, 1),
  });
  return (
    <div className="shell workspace-page">
      <OpsNav permissions={staff.permissions} />
      <h1>Audit history</h1>
      <form action="/ops/audit" role="search" className="stack audit-filters">
        <div className="field-row">
          <Field label="Email or article address" name="q" type="search" defaultValue={values.q} maxLength={100} />
          <Select label="Action" name="action" defaultValue={values.action} options={[["", "Any action"], ...Object.entries(auditLabels)]} />
          <Field label="From (UTC)" name="from" type="date" defaultValue={values.from} />
          <Field label="To (UTC)" name="to" type="date" defaultValue={values.to} />
        </div>
        <div className="button-row"><button className="secondary-button">Search</button>{filtered && <Link href="/ops/audit" className="text-link">Clear</Link>}</div>
      </form>
      <p>{total} {total === 1 ? "event" : "events"}</p>
      <AuditTable items={items} showTarget />
      <Pages page={page} pageCount={pageCount} href={(value) => `/ops/audit?${new URLSearchParams({ ...Object.fromEntries(Object.entries(values).filter(([, text]) => text)), page: String(value) })}`} />
    </div>
  );
}
