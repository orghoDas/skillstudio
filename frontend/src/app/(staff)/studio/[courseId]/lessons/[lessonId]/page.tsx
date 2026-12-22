import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { deleteLessonAction, updateLessonAction } from "@/authoring/actions";
import { requireOwnedCourse } from "@/authoring/page-access";
import { ActionForm } from "@/components/action-form";
import { Field, Select, TextArea } from "@/components/form";
import { LessonContent } from "@/components/lesson-content";

export const metadata: Metadata = { title: "Edit lesson" };

export default async function EditLesson({ params }: { params: Promise<{ courseId: string; lessonId: string }> }) {
  const { courseId, lessonId } = await params;
  const { version, modules } = await requireOwnedCourse(courseId);
  const lesson = modules.flatMap((module) => module.lessons).find((item) => item.id === lessonId);
  if (!lesson || version.state !== "draft") notFound();
  const values = { courseId, lessonId };
  return (
    <div className="shell workspace-page">
      <Link href={`/studio/${courseId}`} className="text-link"><ArrowLeft size={17} aria-hidden /> {version.title}</Link>
      <h1>{lesson.title}</h1>
      <div className="editor-layout">
        <section className="workspace-section">
          <ActionForm action={updateLessonAction} values={values} submit="Save lesson">
            <Field label="Title" name="title" defaultValue={lesson.title} maxLength={140} required />
            <div className="field-row">
              <Select label="Type" name="kind" defaultValue={lesson.kind} options={[["article", "Article"], ["video", "Video"]]} />
              <Field label="Length in minutes" name="durationMinutes" type="number" min={1} max={600} defaultValue={lesson.durationMinutes} required />
            </div>
            <Field label="Video link" name="videoUrl" type="url" defaultValue={lesson.videoUrl ?? ""} maxLength={500} hint="YouTube or Vimeo. Used only for video lessons." />
            <TextArea label="Content" name="body" rows={16} maxLength={50000} defaultValue={lesson.body} hint="Supports Markdown: ## heading, **bold**, - list, `code`, [link](https://…)." />
            <label className="check"><input type="checkbox" name="isPreview" defaultChecked={lesson.isPreview} /> Let guests read this lesson as a preview</label>
          </ActionForm>
          <ActionForm action={deleteLessonAction} values={values} submit="Delete lesson" buttonClass="danger-button" confirm={`Delete “${lesson.title}”?`} />
        </section>
        <section className="workspace-section preview-panel" aria-labelledby="preview-title">
          <h2 id="preview-title">Saved preview</h2>
          {lesson.body || lesson.videoUrl ? <LessonContent {...lesson} /> : <p>Save the lesson to see it as learners will.</p>}
        </section>
      </div>
    </div>
  );
}
