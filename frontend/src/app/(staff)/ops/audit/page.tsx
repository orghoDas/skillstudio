import type { Metadata } from "next";
import type { SearchParams } from "@/catalog/filters";
import { AuditTable, OpsNav, pageNumber, Pages } from "@/components/ops";
import { requireStaff } from "@/staff/access";
import { listAudit } from "@/staff/people";

export const metadata: Metadata = { title: "Audit history" };

export default async function Audit({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const staff = await requireStaff("audit_view");
  const { items, page, pageCount } = await listAudit(pageNumber((await searchParams).page));
  return (
    <div className="shell workspace-page">
      <OpsNav permissions={staff.permissions} />
      <h1>Audit history</h1>
      <AuditTable items={items} showTarget />
      <Pages page={page} pageCount={pageCount} href={(value) => `/ops/audit?page=${value}`} />
    </div>
  );
}
