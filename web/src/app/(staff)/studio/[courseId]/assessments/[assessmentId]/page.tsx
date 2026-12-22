import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { assessmentTitle, plural, releaseLabels } from "@/assessments/labels";
import {
  addQuestionAction, deleteAssessmentAction, deleteQuestionAction, moveQuestionAction, updateAssessmentAction, updateQuestionAction,
} from "@/authoring/assessment-actions";
import { requireOwnedCourse } from "@/authoring/page-access";
import { ActionForm } from "@/components/action-form";
import { Field, Select, TextArea } from "@/components/form";
import { SafeMarkdown } from "@/components/lesson-content";
import { MoveButtons } from "@/components/move-buttons";

export const metadata: Metadata = { title: "Edit questions" };

type Question = { prompt: string; options: string[]; correctOption: number; explanation: string };

function QuestionFields({ question }: { question?: Question }) {
  return (
    <>
      <TextArea label="Question" name="prompt" rows={3} maxLength={5000} defaultValue={question?.prompt} hint="Supports Markdown, including `code`." required />
      <fieldset className="options">
        <legend>Answers. Select the correct one, and leave spare rows empty.</legend>
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <div key={index} className="option-row">
            <label className="option-mark"><input type="radio" name="correct" value={index} aria-label={`Answer ${index + 1} is correct`} defaultChecked={question?.correctOption === index} required /></label>
            <input type="text" name={`option-${index}`} aria-label={`Answer ${index + 1}`} maxLength={500} defaultValue={question?.options[index]} required={index < 2} />
          </div>
        ))}
      </fieldset>
      <TextArea label="Explanation" name="explanation" rows={2} maxLength={2000} defaultValue={question?.explanation} hint="Optional. Shown with the correct answer." />
    </>
  );
}

export default async function EditAssessment({ params }: { params: Promise<{ courseId: string; assessmentId: string }> }) {
  const { courseId, assessmentId } = await params;
  const { version, modules, sets } = await requireOwnedCourse(courseId);
  const set = sets.find((item) => item.id === assessmentId);
  if (!set || version.state !== "draft") notFound();
  const lesson = modules.flatMap((module) => module.lessons).find((item) => item.id === set.lessonId);
  const values = { courseId, assessmentId };
  const kind = lesson ? "quiz" : "exam";
  return (
    <div className="shell workspace-page">
      <Link href={lesson ? `/studio/${courseId}/lessons/${lesson.id}` : `/studio/${courseId}`} className="text-link"><ArrowLeft size={17} aria-hidden /> {lesson?.title ?? version.title}</Link>
      <h1>{assessmentTitle(lesson?.title ?? null)}</h1>
      <div className="editor-layout">
        <section className="workspace-section" aria-labelledby="questions-title">
          <h2 id="questions-title">{plural(set.questions.length, "question")}</h2>
          {set.questions.map((question, index) => (
            <section key={question.id} className="module-editor question-editor" aria-label={`Question ${index + 1}`}>
              <div className="module-heading">
                <div className="lesson-body"><SafeMarkdown>{question.prompt}</SafeMarkdown></div>
                <MoveButtons action={moveQuestionAction} values={{ ...values, questionId: question.id }} name={`question ${index + 1}`} first={index === 0} last={index === set.questions.length - 1} />
              </div>
              <p>Correct: {question.options[question.correctOption]}</p>
              <details className="more"><summary><ChevronRight size={16} aria-hidden /><span>Edit or delete question {index + 1}</span></summary>
                <ActionForm action={updateQuestionAction} values={{ ...values, questionId: question.id }} submit="Save question" buttonClass="secondary-button" guard><QuestionFields question={question} /></ActionForm>
                <ActionForm action={deleteQuestionAction} values={{ ...values, questionId: question.id }} stays submit="Delete question" buttonClass="danger-button" confirm={`Delete question ${index + 1}?`} />
              </details>
            </section>
          ))}
          <section className="module-editor" aria-labelledby="add-title">
            <h3 id="add-title">New question</h3>
            <ActionForm action={addQuestionAction} values={values} submit="Add question" clearOnSuccess guard><QuestionFields /></ActionForm>
          </section>
        </section>
        <section className="workspace-section">
          <h2>Rules</h2>
          <ActionForm action={updateAssessmentAction} values={values} submit="Save rules" buttonClass="secondary-button" guard>
            <Field label="Passing score (%)" name="passingPercent" type="number" min={1} max={100} defaultValue={set.passingPercent} required />
            <Field label="Time limit in minutes" name="timeLimitMinutes" type="number" min={1} max={600} defaultValue={set.timeLimitMinutes ?? ""} hint="Leave empty for no limit." />
            <Field label="Attempts" name="maxAttempts" type="number" min={1} max={100} defaultValue={set.maxAttempts ?? ""} hint="Leave empty for unlimited. You can allow a learner one more later." />
            <Select label="Show correct answers" name="answerRelease" defaultValue={set.answerRelease} options={Object.entries(releaseLabels)} />
          </ActionForm>
          <ActionForm action={deleteAssessmentAction} values={values} submit={`Delete ${kind}`} buttonClass="danger-button" confirm={`Delete this ${kind} and its questions?`} />
        </section>
      </div>
    </div>
  );
}
