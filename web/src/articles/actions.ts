"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { currentUser } from "@/auth/session";
import { clearDraftDiagrams } from "@/content/diagrams";
import { choice, FieldError, id, longText, text, wholeNumber, type ActionState } from "@/forms/fields";
import { consumeRateLimit } from "@/security/rate-limit";
import * as service from "./service";
import { maxSectionLength } from "./text";

// Public endpoints. "author" checks the session and limit, these check input, and
// the service checks ownership and the article's state in each transaction.

async function author(work: (userId: string) => Promise<ActionState>): Promise<ActionState> {
  const user = await currentUser();
  if (!user) return { error: "Your session ended. Sign in again in another tab, then retry." };
  if (!await consumeRateLimit(`writing:${user.id}`, 120, 60_000)) return { error: "Too many changes at once. Wait a minute and try again." };
  try {
    return await work(user.id);
  } catch (error) {
    if (error instanceof FieldError || error instanceof service.ArticleError) return { error: error.message, field: error.field };
    throw error;
  }
}

/** Reads the article's ID, and makes its pages load again. */
function refresh(form: FormData) {
  const articleId = id(form, "articleId");
  revalidatePath("/write", "layout");
  return articleId;
}

function website(form: FormData) {
  const value = text(form, "website", "Website", 200, false);
  if (!value) return null;
  const url = URL.parse(value);
  if (!url || !["https:", "http:"].includes(url.protocol)) throw new FieldError("Website must be a full address, starting with https://.", "website");
  return url.href.slice(0, 200) === url.href ? url.href : value;
}

export async function saveProfileAction(_: ActionState, form: FormData) {
  let first = false;
  const state = await author(async (userId) => {
    first = !await service.getProfile(userId);
    await service.saveProfile(userId, {
      handle: text(form, "handle", "Handle", 30).toLowerCase(), publicName: text(form, "publicName", "Name", 80), bio: text(form, "bio", "About you", 500, false), website: website(form),
    });
    revalidatePath("/account");
    return { ok: "Profile saved" };
  });
  if (first && state.ok) redirect("/write/new");
  return state;
}

export async function createArticleAction(_: ActionState, form: FormData) {
  let articleId = "";
  const state = await author(async (userId) => {
    articleId = await service.createArticle(userId, { title: text(form, "title", "Title", 140), topicId: id(form, "topicId") });
    return {};
  });
  if (articleId) redirect(`/write/${articleId}`);
  return state;
}

export async function updateArticleAction(_: ActionState, form: FormData) {
  return author(async (userId) => {
    await service.updateDetails(userId, refresh(form), {
      title: text(form, "title", "Title", 140), summary: text(form, "summary", "Summary", 320, false), topicId: id(form, "topicId"), slug: text(form, "slug", "Address", 120),
    });
    return { ok: "Details saved" };
  });
}

export async function addSectionAction(_: ActionState, form: FormData) {
  let destination = "";
  const state = await author(async (userId) => {
    const articleId = refresh(form);
    destination = `/write/${articleId}/${await service.addSection(userId, articleId, text(form, "title", "Section title", 140))}`;
    return {};
  });
  if (destination) redirect(destination);
  return state;
}

/** Saves the editor. The page that comes back with the result holds the new preview. */
export async function saveSectionAction(form: FormData): Promise<ActionState & { revision?: number }> {
  let revision: number | undefined;
  const state = await author(async (userId) => {
    const [articleId, sectionId] = [id(form, "articleId"), id(form, "sectionId")];
    revision = await service.updateSection(userId, articleId, sectionId, wholeNumber(form, "revision", "Revision", 1, 999_999), {
      title: text(form, "title", "Section title", 140), body: longText(form, "body", "A section", maxSectionLength),
    });
    refresh(form);
    // Housekeeping, which must never cost anyone their save.
    await clearDraftDiagrams().catch((error: unknown) => console.error("Diagram cleanup failed:", error instanceof Error ? error.message : "unknown error"));
    return {};
  });
  return { ...state, revision };
}

export async function moveSectionAction(_: ActionState, form: FormData) {
  return author(async (userId) => {
    await service.moveSection(userId, refresh(form), id(form, "sectionId"), choice(form, "direction", "Direction", ["up", "down"]));
    return {};
  });
}

export async function deleteSectionAction(_: ActionState, form: FormData) {
  let destination = "";
  const state = await author(async (userId) => {
    const articleId = refresh(form);
    await service.deleteSection(userId, articleId, id(form, "sectionId"));
    destination = `/write/${articleId}`;
    return {};
  });
  if (destination) redirect(destination);
  return state;
}

export async function publishAction(_: ActionState, form: FormData) {
  return author(async (userId) => ({ ok: await service.publishDraft(userId, refresh(form)) === "published" ? "Published" : "Submitted for review" }));
}

export async function withdrawSubmissionAction(_: ActionState, form: FormData) {
  return author(async (userId) => {
    await service.withdrawSubmission(userId, refresh(form));
    return {};
  });
}

export async function startUpdateAction(_: ActionState, form: FormData) {
  return author(async (userId) => {
    await service.startUpdate(userId, refresh(form));
    return {};
  });
}

export async function deleteArticleDraftAction(_: ActionState, form: FormData) {
  let gone = false;
  const state = await author(async (userId) => {
    gone = await service.deleteDraft(userId, refresh(form));
    return {};
  });
  if (gone) redirect("/write");
  return state;
}

export async function takeDownAction(_: ActionState, form: FormData) {
  return author(async (userId) => {
    await service.setWithdrawn(userId, refresh(form), choice(form, "withdrawn", "Choice", ["true", "false"]) === "true");
    return {};
  });
}
