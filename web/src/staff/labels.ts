import type { Permission } from "./permissions";

export const permissionLabels: Record<Permission, string> = {
  reviews_view: "See course reviews",
  reviews_decide: "Publish or return courses",
  people_view: "Look up people",
  audit_view: "Read the audit history",
  certificates_manage: "Revoke and restore certificates",
};

export const roleLabels = { student: "Student", instructor: "Instructor", admin: "Superuser" } as const;

export const formatTime = (date: Date) => new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(date) + " UTC";
