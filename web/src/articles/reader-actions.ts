"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/auth/session";
import type { ActionState } from "@/forms/fields";
import { consumeRateLimit } from "@/security/rate-limit";
import { markRead, setSaved } from "./library";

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
  revalidatePath("/", "layout");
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
