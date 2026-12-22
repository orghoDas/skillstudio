"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/auth/session";
import { consumeRateLimit } from "@/security/rate-limit";
import { completeLesson, enroll, isId, resumeLessonId, saveNote, setBookmark, setWishlist } from "./service";

// Server Actions are public endpoints. Each one checks the session, its input,
// and a per-user limit here, and the service checks access to the record.

export type ActionState = { ok?: string; error?: string };

const minute = 60_000;
const slugPattern = /^[a-z0-9-]{1,120}$/;
const busy: ActionState = { error: "Too many changes at once. Wait a minute and try again." };
const unavailable: ActionState = { error: "This lesson isn’t available to you." };

async function learner() {
  const user = await requireUser();
  return { user, allowed: await consumeRateLimit(`learning:${user.id}`, 60, minute) };
}

export async function enrollAction(_: ActionState, form: FormData): Promise<ActionState> {
  const slug = form.get("slug");
  const { user, allowed } = await learner();
  if (!allowed) return busy;
  if (typeof slug !== "string" || !slugPattern.test(slug) || !await enroll(user.id, slug)) {
    return { error: "This course isn’t open for enrollment." };
  }
  const lessonId = await resumeLessonId(user.id, slug);
  redirect(lessonId ? `/courses/${slug}/lessons/${lessonId}` : "/learn");
}

export async function completeLessonAction(_: ActionState, form: FormData): Promise<ActionState> {
  const lessonId = form.get("lessonId");
  const { user, allowed } = await learner();
  if (!allowed) return busy;
  const result = isId(lessonId) ? await completeLesson(user.id, lessonId) : null;
  if (!result) return unavailable;
  revalidatePath("/learn");
  redirect(result.nextLessonId ? `/courses/${result.slug}/lessons/${result.nextLessonId}` : `/learn?finished=${result.slug}`);
}

export async function saveNoteAction(_: ActionState, form: FormData): Promise<ActionState> {
  const lessonId = form.get("lessonId");
  const body = form.get("body");
  const { user, allowed } = await learner();
  if (!allowed) return busy;
  if (!isId(lessonId) || typeof body !== "string") return unavailable;
  const note = body.replaceAll("\0", "").replaceAll("\r\n", "\n").trim();
  if (note.length > 5000) return { error: "Keep notes to 5,000 characters or fewer." };
  if (!await saveNote(user.id, lessonId, note)) return unavailable;
  return { ok: note ? "Note saved" : "Note removed" };
}

export async function bookmarkAction(_: ActionState, form: FormData): Promise<ActionState> {
  const lessonId = form.get("lessonId");
  const { user, allowed } = await learner();
  if (!allowed) return busy;
  if (!isId(lessonId) || !await setBookmark(user.id, lessonId, form.get("saved") === "true")) return unavailable;
  revalidatePath("/", "layout");
  return {};
}

export async function wishlistAction(_: ActionState, form: FormData): Promise<ActionState> {
  const slug = form.get("slug");
  const { user, allowed } = await learner();
  if (!allowed) return busy;
  if (typeof slug !== "string" || !slugPattern.test(slug) || !await setWishlist(user.id, slug, form.get("saved") === "true")) {
    return { error: "This course isn’t available." };
  }
  revalidatePath("/", "layout");
  return {};
}
