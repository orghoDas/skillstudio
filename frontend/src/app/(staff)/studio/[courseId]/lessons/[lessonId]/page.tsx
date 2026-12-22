import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { addAssessmentAction } from "@/authoring/assessment-actions";
import { deleteLessonAction, updateLessonAction } from "@/authoring/actions";
import { requireOwnedCourse } from "@/authoring/page-access";
import { ActionForm } from "@/components/action-form";
import { Field, Select, TextArea } from "@/components/form";
import { LessonContent } from "@/components/lesson-content";

export const metadata: Metadata = { title: "Edit lesson" };

export default async function EditLesson({ params }: { params: Promise<{ courseId: string; lessonId: string }> }) {
  const { courseId, lessonId } = await params;
  const { version, modules, sets } = await requireOwnedCourse(courseId);
  const lesson = modules.flatMap((module) => module.lessons).find((item) => item.id === lessonId);
  if (!lesson || version.state !== "draft") notFound();
  const quiz = sets.find((set) => set.lessonId === lessonId);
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
          <section className="workspace-section">
            <h2>Quiz</h2>
            <p>{quiz ? `${quiz.questions.length} ${quiz.questions.length === 1 ? "question" : "questions"}. Learners finish this lesson by passing it.` : "With a quiz, learners finish this lesson by passing it."}</p>
            {quiz ? <Link className="secondary-button" href={`/studio/${courseId}/assessments/${quiz.id}`}>Edit quiz</Link>
              : <ActionForm action={addAssessmentAction} values={values} submit="Add a quiz" buttonClass="secondary-button" />}
          </section>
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
