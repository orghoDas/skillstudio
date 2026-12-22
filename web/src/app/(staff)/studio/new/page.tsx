import type { Metadata } from "next";
import { createCourseAction } from "@/authoring/actions";
import { requireInstructor } from "@/authoring/page-access";
import { listCategories } from "@/authoring/service";
import { ActionForm } from "@/components/action-form";
import { CourseFields } from "@/components/course-fields";

export const metadata: Metadata = { title: "New course" };

export default async function NewCourse() {
  await requireInstructor();
  return (
    <div className="shell workspace-page form-page">
      <h1>New course</h1>
      <ActionForm action={createCourseAction} submit="Create draft" guard><CourseFields categories={await listCategories()} /></ActionForm>
    </div>
  );
}
