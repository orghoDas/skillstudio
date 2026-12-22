import { notFound, redirect } from "next/navigation";
import { requireStaff } from "@/staff/access";

export default async function Operations() {
  const { permissions } = await requireStaff();
  if (permissions.has("reviews_view")) redirect("/ops/reviews");
  if (permissions.has("people_view")) redirect("/ops/people");
  if (permissions.has("certificates_manage")) redirect("/ops/certificates");
  if (permissions.has("audit_view")) redirect("/ops/audit");
  notFound();
}
