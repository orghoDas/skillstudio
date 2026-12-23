"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/auth/session";
import { reportReasons } from "@/db/schema";
import { choice, FieldError, text, type ActionState } from "@/forms/fields";
import { consumeRateLimit } from "@/security/rate-limit";
import { markRead, setSaved } from "./library";
import { reportArticle } from "./moderation";
import { ArticleError } from "./service";

// Public endpoints. Each one checks the session, its input and a per-user limit.
// The library functions only find published articles.

const slug = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};
const allowed = (userId: string) => consumeRateLimit(`reading:${userId}`, 60, 60_000);
const busy: ActionState = { error: "Too many changes at once. Wait a minute and try again." };
const gone: ActionState = { error: "This article isn’t available any more." };

export async function saveArticleAction(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  if (!await allowed(user.id)) return busy;
  if (!await setSaved(user.id, slug(form, "article"), form.get("saved") === "true")) return gone;
  // The library keeps showing what was just removed, with a way to undo it.
  if (form.get("stay") !== "true") revalidatePath("/", "layout");
  return {};
}

export async function readSectionAction(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  if (!await allowed(user.id)) return busy;
  const next = await markRead(user.id, slug(form, "article"), slug(form, "section"));
  if (!next) return gone;
  revalidatePath("/", "layout");
  redirect(next);
}

export async function reportArticleAction(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  try {
    const report = { reason: choice(form, "reason", "Reason", reportReasons), note: text(form, "note", "Details", 1000, form.get("reason") === "other") };
    if (!await consumeRateLimit(`report:${user.id}`, 10, 24 * 60 * 60_000)) return { error: "You’ve sent several reports today. Try again tomorrow." };
    await reportArticle(user.id, slug(form, "article"), report);
    revalidatePath("/ops", "layout");
    return { ok: "Thank you. Our staff will read your report." };
  } catch (error) {
    if (error instanceof FieldError || error instanceof ArticleError) return { error: error.message, field: error.field };
    throw error;
  }
}
