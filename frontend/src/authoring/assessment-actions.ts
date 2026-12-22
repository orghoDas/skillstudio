"use server";

import { redirect } from "next/navigation";
import { answerRelease } from "@/db/schema";
import { choice, FieldError, id, optionalNumber, text, wholeNumber, type ActionState } from "@/forms/fields";
import { author, direction, refresh } from "./action-helpers";
import * as assessments from "./assessments";

// Public endpoints, guarded the same way as the ones in actions.ts.

export async function addAssessmentAction(_: ActionState, form: FormData) {
  let destination = "";
  const state = await author(async (userId) => {
    const courseId = refresh(id(form, "courseId"));
    const assessmentId = await assessments.addAssessment(userId, courseId, form.has("lessonId") ? id(form, "lessonId") : null);
    destination = `/studio/${courseId}/assessments/${assessmentId}`;
    return {};
  });
  if (destination) redirect(destination);
  return state;
}

export async function updateAssessmentAction(_: ActionState, form: FormData) {
  return author(async (userId) => {
    await assessments.updateAssessment(userId, refresh(id(form, "courseId")), id(form, "assessmentId"), {
      passingPercent: wholeNumber(form, "passingPercent", "Passing score", 1, 100),
      timeLimitMinutes: optionalNumber(form, "timeLimitMinutes", "Time limit", 1, 600),
      maxAttempts: optionalNumber(form, "maxAttempts", "Attempts", 1, 100),
      answerRelease: choice(form, "answerRelease", "Time to show answers", answerRelease.enumValues),
    });
    return { ok: "Rules saved" };
  });
}

export async function deleteAssessmentAction(_: ActionState, form: FormData) {
  let destination = "";
  const state = await author(async (userId) => {
    const courseId = refresh(id(form, "courseId"));
    await assessments.deleteAssessment(userId, courseId, id(form, "assessmentId"));
    destination = `/studio/${courseId}`;
    return {};
  });
  if (destination) redirect(destination);
  return state;
}

function question(form: FormData): assessments.QuestionDetails {
  const prompt = text(form, "prompt", "Question", 5000);
  const filled = [0, 1, 2, 3, 4, 5]
    .map((index) => ({ value: text(form, `option-${index}`, `Answer ${index + 1}`, 500, false), correct: form.get("correct") === String(index) }))
    .filter((option) => option.value);
  if (filled.length < 2) throw new FieldError("Write at least two answers.");
  if (new Set(filled.map((option) => option.value)).size < filled.length) throw new FieldError("Each answer must be different.");
  const correctOption = filled.findIndex((option) => option.correct);
  if (correctOption < 0) throw new FieldError("Mark one of the written answers as correct.");
  return { prompt, options: filled.map((option) => option.value), correctOption, explanation: text(form, "explanation", "Explanation", 2000, false) };
}

export async function addQuestionAction(_: ActionState, form: FormData) {
  return author(async (userId) => {
    await assessments.addQuestion(userId, refresh(id(form, "courseId")), id(form, "assessmentId"), question(form));
    return { ok: "Question added" };
  });
}

export async function updateQuestionAction(_: ActionState, form: FormData) {
  return author(async (userId) => {
    await assessments.updateQuestion(userId, refresh(id(form, "courseId")), id(form, "assessmentId"), id(form, "questionId"), question(form));
    return { ok: "Question saved" };
  });
}

export async function moveQuestionAction(_: ActionState, form: FormData) {
  return author(async (userId) => {
    await assessments.moveQuestion(userId, refresh(id(form, "courseId")), id(form, "assessmentId"), id(form, "questionId"), direction(form));
    return {};
  });
}

export async function deleteQuestionAction(_: ActionState, form: FormData) {
  return author(async (userId) => {
    await assessments.deleteQuestion(userId, refresh(id(form, "courseId")), id(form, "assessmentId"), id(form, "questionId"));
    return {};
  });
}

export async function allowAttemptAction(_: ActionState, form: FormData) {
  return author(async (userId) => {
    await assessments.allowAttempt(userId, refresh(id(form, "courseId")), id(form, "assessmentId"), id(form, "enrollmentId"));
    return {};
  });
}
