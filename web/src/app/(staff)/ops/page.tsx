import { notFound, redirect } from "next/navigation";
import { opsPages } from "@/components/ops";
import { requireStaff } from "@/staff/access";

export default async function Operations() {
  const { permissions } = await requireStaff();
  redirect(opsPages.find(({ permission }) => permissions.has(permission))?.href ?? notFound());
}
