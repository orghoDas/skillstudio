import "server-only";

import { notFound } from "next/navigation";
import { requireUser } from "@/auth/session";
import { isId } from "@/forms/fields";
import { getOwnedCourse } from "./service";

/** Use at the top of every studio page. Students see a 404. */
export async function requireInstructor() {
  const user = await requireUser();
  if (user.role === "student") notFound();
  return user;
}

export async function requireOwnedCourse(courseId: string) {
  const user = await requireInstructor();
  return (isId(courseId) ? await getOwnedCourse(user.id, courseId) : null) ?? notFound();
}
