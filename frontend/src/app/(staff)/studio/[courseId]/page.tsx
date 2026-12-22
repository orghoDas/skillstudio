import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDown, ArrowLeft, ArrowUp } from "lucide-react";
import {
  addLessonAction, addModuleAction, archiveAction, deleteDraftAction, deleteModuleAction, moveLessonAction, moveModuleAction,
  renameModuleAction, reviseAction, submitAction, updateDetailsAction, withdrawAction,
} from "@/authoring/actions";
import { courseLabel } from "@/authoring/labels";
import { requireOwnedCourse } from "@/authoring/page-access";
import { listCategories, submissionProblems } from "@/authoring/service";
import { formatDuration } from "@/catalog/filters";
import { ActionForm } from "@/components/action-form";
import { CourseFields } from "@/components/course-fields";

export const metadata: Metadata = { title: "Edit course" };

function MoveButtons({ action, values, name, first, last }: {
  action: typeof moveModuleAction; values: Record<string, string>; name: string; first: boolean; last: boolean;
}) {
  return (
    <>
      <ActionForm action={action} className="inline-form" buttonClass="icon-button" disabled={first} label={`Move ${name} up`} submit={<ArrowUp size={16} aria-hidden />} values={{ ...values, direction: "up" }} />
      <ActionForm action={action} className="inline-form" buttonClass="icon-button" disabled={last} label={`Move ${name} down`} submit={<ArrowDown size={16} aria-hidden />} values={{ ...values, direction: "down" }} />
    </>
  );
}

export default async function EditCourse({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  const { course, version, modules } = await requireOwnedCourse(courseId);
  const editable = version.state === "draft" && course.status !== "archived";
  const problems = editable ? submissionProblems(version, modules) : [];
  const values = { courseId };

  return (
    <div className="shell workspace-page">
      <Link href="/studio" className="text-link"><ArrowLeft size={17} aria-hidden /> All courses</Link>
      <div className="page-title">
        <div>
          <h1>{version.title}</h1>
          <p className="status-line">{courseLabel(course.status, version.state, version.feedback)} · Version {version.number}{version.durationMinutes > 0 && ` · ${formatDuration(version.durationMinutes)}`}</p>
        </div>
        <div className="button-row">
          <Link className="secondary-button" href={`/studio/${courseId}/preview`}>Preview</Link>
          {course.status === "published" && <Link className="secondary-button" href={`/courses/${course.slug}`}>View live course</Link>}
        </div>
      </div>

      {version.feedback && <section className="notice notice--attention"><h2>Reviewer feedback</h2><p className="preserve-lines">{version.feedback}</p></section>}
      {version.state === "in_review" && (
        <section className="notice"><p>A reviewer is checking this version. Withdraw it if you need to make changes.</p>
          <ActionForm action={withdrawAction} values={values} submit="Withdraw submission" buttonClass="secondary-button" />
        </section>
      )}
      {version.state === "published" && course.status === "published" && (
        <section className="notice"><p>This version is live. A revision starts as a copy, and current learners keep the version they started.</p>
          <div className="button-row">
            <ActionForm action={reviseAction} values={values} submit="Start a revision" />
            <ActionForm action={archiveAction} values={values} submit="Archive course" buttonClass="secondary-button" confirm="Archive this course? It leaves the catalog and can’t be reopened. Enrolled learners keep access." />
          </div>
        </section>
      )}

      {editable && (
        <div className="editor-layout">
          <section className="workspace-section" aria-labelledby="curriculum-title">
            <h2 id="curriculum-title">Curriculum</h2>
            {modules.map((module, index) => (
              <section key={module.id} className="module-editor" aria-label={module.title}>
                <div className="module-heading">
                  <h3>{module.title}</h3>
                  <MoveButtons action={moveModuleAction} values={{ ...values, moduleId: module.id }} name={module.title} first={index === 0} last={index === modules.length - 1} />
                </div>
                <ol className="lesson-rows">
                  {module.lessons.map((lesson, position) => (
                    <li key={lesson.id}>
                      <div><Link href={`/studio/${courseId}/lessons/${lesson.id}`}>{lesson.title}</Link>
                      <span>{lesson.kind === "video" ? "Video" : "Article"}{lesson.isPreview && ", preview"} · {lesson.durationMinutes} min</span></div>
                      <MoveButtons action={moveLessonAction} values={{ ...values, lessonId: lesson.id }} name={lesson.title} first={position === 0} last={position === module.lessons.length - 1} />
                    </li>
                  ))}
                </ol>
                <ActionForm action={addLessonAction} values={{ ...values, moduleId: module.id }} className="add-row" submit="Add lesson" buttonClass="secondary-button">
                  <input name="title" aria-label={`New lesson in ${module.title}`} placeholder="Lesson title" maxLength={140} required />
                </ActionForm>
                <details className="more"><summary>Rename or delete module</summary>
                  <ActionForm action={renameModuleAction} values={{ ...values, moduleId: module.id }} className="add-row" submit="Rename" buttonClass="secondary-button">
                    <input name="title" aria-label={`Rename ${module.title}`} defaultValue={module.title} maxLength={140} required />
                  </ActionForm>
                  <ActionForm action={deleteModuleAction} values={{ ...values, moduleId: module.id }} submit="Delete module" buttonClass="danger-button" confirm={`Delete “${module.title}” and its ${module.lessons.length} lessons?`} />
                </details>
              </section>
            ))}
            <ActionForm action={addModuleAction} values={values} className="add-row" submit="Add module" buttonClass="secondary-button" clearOnSuccess>
              <input name="title" aria-label="New module" placeholder="Module title" maxLength={140} required />
            </ActionForm>
          </section>

          <div className="workspace-section">
            <section className="workspace-section">
              <h2>Details</h2>
              <ActionForm action={updateDetailsAction} values={values} submit="Save details" buttonClass="secondary-button">
                <CourseFields categories={await listCategories()} values={{ ...version, categoryId: course.categoryId }} topicLocked={course.status !== "draft"} />
              </ActionForm>
            </section>
            <section className="workspace-section">
              <h2>Review</h2>
              {problems.length > 0
                ? <><p>Before you submit:</p><ul className="problems">{problems.map((problem) => <li key={problem}>{problem}</li>)}</ul></>
                : <p>This version is ready. A reviewer publishes it or returns it with feedback.</p>}
              <ActionForm action={submitAction} values={values} submit="Submit for review" disabled={problems.length > 0} />
            </section>
            <ActionForm action={deleteDraftAction} values={values} submit={course.status === "draft" ? "Delete course" : "Delete revision"} buttonClass="danger-button"
              confirm={course.status === "draft" ? "Delete this course and all its lessons? This can’t be undone." : "Delete this revision? The live version stays as it is."} />
          </div>
        </div>
      )}
    </div>
  );
}
