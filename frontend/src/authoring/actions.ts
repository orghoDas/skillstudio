"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { courseArtwork, levels, lessonKind } from "@/db/schema";
import { choice, id, text, wholeNumber, type ActionState } from "@/forms/fields";
import { author, direction, refresh } from "./action-helpers";
import * as authoring from "./service";

// Public endpoints. "author" checks the session and limit, these check input, and
// the service checks the instructor role and course ownership in each transaction.

function details(form: FormData) {
  return {
    title: text(form, "title", "Title", 140),
    summary: text(form, "summary", "Summary", 320, false),
    description: text(form, "description", "Description", 5000, false),
    level: choice(form, "level", "Level", levels),
    artwork: choice(form, "artwork", "Cover", courseArtwork.enumValues),
    categoryId: id(form, "categoryId"),
  };
}

export async function createCourseAction(_: ActionState, form: FormData) {
  let courseId = "";
  const state = await author(async (userId) => {
    courseId = await authoring.createCourse(userId, details(form));
    return {};
  });
  if (courseId) redirect(`/studio/${courseId}`);
  return state;
}

export async function updateDetailsAction(_: ActionState, form: FormData) {
  return author(async (userId) => {
    await authoring.updateDetails(userId, refresh(id(form, "courseId")), details(form));
    return { ok: "Details saved" };
  });
}

export async function addModuleAction(_: ActionState, form: FormData) {
  return author(async (userId) => {
    await authoring.addModule(userId, refresh(id(form, "courseId")), text(form, "title", "Module title", 140));
    return { ok: "Module added" };
  });
}

export async function renameModuleAction(_: ActionState, form: FormData) {
  return author(async (userId) => {
    await authoring.renameModule(userId, refresh(id(form, "courseId")), id(form, "moduleId"), text(form, "title", "Module title", 140));
    return { ok: "Module renamed" };
  });
}

export async function moveModuleAction(_: ActionState, form: FormData) {
  return author(async (userId) => {
    await authoring.moveModule(userId, refresh(id(form, "courseId")), id(form, "moduleId"), direction(form));
    return {};
  });
}

export async function deleteModuleAction(_: ActionState, form: FormData) {
  return author(async (userId) => {
    await authoring.deleteModule(userId, refresh(id(form, "courseId")), id(form, "moduleId"));
    return {};
  });
}

export async function addLessonAction(_: ActionState, form: FormData) {
  let destination = "";
  const state = await author(async (userId) => {
    const courseId = refresh(id(form, "courseId"));
    const lessonId = await authoring.addLesson(userId, courseId, id(form, "moduleId"), text(form, "title", "Lesson title", 140));
    destination = `/studio/${courseId}/lessons/${lessonId}`;
    return {};
  });
  if (destination) redirect(destination);
  return state;
}

export async function updateLessonAction(_: ActionState, form: FormData) {
  return author(async (userId) => {
    await authoring.updateLesson(userId, refresh(id(form, "courseId")), id(form, "lessonId"), {
      title: text(form, "title", "Title", 140),
      kind: choice(form, "kind", "Type", lessonKind.enumValues),
      videoUrl: text(form, "videoUrl", "Video link", 500, false) || null,
      durationMinutes: wholeNumber(form, "durationMinutes", "Length", 1, 600),
      isPreview: form.get("isPreview") === "on",
      body: text(form, "body", "Content", 50_000, false),
    });
    return { ok: "Lesson saved" };
  });
}

export async function moveLessonAction(_: ActionState, form: FormData) {
  return author(async (userId) => {
    await authoring.moveLesson(userId, refresh(id(form, "courseId")), id(form, "lessonId"), direction(form));
    return {};
  });
}

export async function deleteLessonAction(_: ActionState, form: FormData) {
  let destination = "";
  const state = await author(async (userId) => {
    const courseId = refresh(id(form, "courseId"));
    await authoring.deleteLesson(userId, courseId, id(form, "lessonId"));
    destination = `/studio/${courseId}`;
    return {};
  });
  if (destination) redirect(destination);
  return state;
}

export async function submitAction(_: ActionState, form: FormData) {
  return author(async (userId) => {
    await authoring.submitForReview(userId, refresh(id(form, "courseId")));
    return { ok: "Submitted for review" };
  });
}

export async function withdrawAction(_: ActionState, form: FormData) {
  return author(async (userId) => {
    await authoring.withdrawSubmission(userId, refresh(id(form, "courseId")));
    return { ok: "Submission withdrawn" };
  });
}

export async function reviseAction(_: ActionState, form: FormData) {
  return author(async (userId) => {
    await authoring.startRevision(userId, refresh(id(form, "courseId")));
    return { ok: "Revision started" };
  });
}

export async function deleteDraftAction(_: ActionState, form: FormData) {
  let deletedCourse = false;
  const state = await author(async (userId) => {
    deletedCourse = await authoring.deleteDraft(userId, refresh(id(form, "courseId")));
    return { ok: "Draft deleted" };
  });
  if (deletedCourse) redirect("/studio");
  return state;
}

export async function archiveAction(_: ActionState, form: FormData) {
  return author(async (userId) => {
    await authoring.archiveCourse(userId, refresh(id(form, "courseId")));
    return { ok: "Course archived" };
  });
}
