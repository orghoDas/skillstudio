"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { dismissReports } from "@/articles/moderation";
import { ArticleError, authorContact, decideReview, removeArticle, restoreArticle, setAuthorTrust } from "@/articles/service";
import { addTopic, moveTopic, renameTopic, setTopicActive } from "@/articles/topics";
import { permissions, trustLevels, userRole } from "@/db/schema";
import { articleApprovedEmail, articleRemovedEmail, articleRestoredEmail, articleReturnedEmail, type Email } from "@/email/messages";
import { sendEmail } from "@/email/send";
import { choice, FieldError, id, isId, text, type ActionState } from "@/forms/fields";
import { requireStaff, requireStaffAccount } from "./access";
import { verifyStaffCode } from "./mfa";
import { changeGrants, changeRole, resetAuthenticator, setDeactivated, signOutEverywhere } from "./people";

// Public endpoints. Each checks the staff session, second factor, and permission;
// the services check the permission again inside their transactions.

const refused: ActionState = { error: "That change isn’t allowed. You can’t change your own access, and the person needs a verified email." };

const supportRefused: ActionState = { error: "That change isn’t allowed, or someone already made it. Only a superuser can act on staff accounts." };

async function attempt(work: () => Promise<ActionState>): Promise<ActionState> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof FieldError || error instanceof ArticleError) return { error: error.message, field: error.field };
    throw error;
  }
}

export async function verifyAction(_: ActionState, form: FormData): Promise<ActionState> {
  const staff = await requireStaffAccount();
  const input = form.get("code");
  const result = await verifyStaffCode(staff.id, staff.sessionId, typeof input === "string" ? input.slice(0, 40) : "");
  if (!result.ok) {
    return { error: result.reason === "limited" ? "Too many attempts. Wait five minutes and try again." : "That code isn’t right, or was already used. Try the next one." };
  }
  if (result.recoveryCodes) return { codes: result.recoveryCodes };
  redirect("/ops");
}

/** Tells an author what was decided, after the response. The decision stands even if the email fails. */
function tellAuthor(articleId: string, write: (to: string, url: string) => Email, page: "write" | "read" = "write") {
  after(async () => {
    try {
      const contact = await authorContact(articleId);
      const url = new URL(page === "read" ? `/articles/${contact?.slug}` : `/write/${articleId}`, process.env.BETTER_AUTH_URL).toString();
      if (contact) await sendEmail(write(contact.email, url), "article");
    } catch (error) {
      console.error("Author notice failed:", error instanceof Error ? error.message : "unknown error");
    }
  });
}

export async function decideReviewAction(_: ActionState, form: FormData): Promise<ActionState> {
  const staff = await requireStaff("reviews_decide");
  let articleId = "";
  const state = await attempt(async () => {
    const versionId = id(form, "versionId");
    const submittedAt = text(form, "submittedAt", "Submission", 40);
    const publish = choice(form, "decision", "Decision", ["publish", "return"]) === "publish";
    articleId = await decideReview(staff.id, versionId, submittedAt, publish ? { publish } : { publish, feedback: text(form, "feedback", "Feedback", 2000) });
    if (publish) tellAuthor(articleId, articleApprovedEmail, "read"); else tellAuthor(articleId, articleReturnedEmail);
    return {};
  });
  if (state.error) return state;
  revalidatePath("/", "layout");
  redirect(`/ops/reviews?decided=${articleId}`);
}

export async function changeRoleAction(_: ActionState, form: FormData): Promise<ActionState> {
  const staff = await requireStaff("superuser");
  return attempt(async () => {
    if (!await changeRole(staff.id, id(form, "personId"), choice(form, "role", "Role", userRole.enumValues))) return refused;
    revalidatePath("/ops/people", "layout");
    return { ok: "Role saved" };
  });
}

export async function changeGrantsAction(_: ActionState, form: FormData): Promise<ActionState> {
  const staff = await requireStaff("superuser");
  return attempt(async () => {
    const wanted = permissions.filter((permission) => form.getAll("permission").includes(permission));
    if (!await changeGrants(staff.id, id(form, "personId"), wanted)) return refused;
    revalidatePath("/ops/people", "layout");
    return { ok: "Permissions saved" };
  });
}

export async function resetAuthenticatorAction(_: ActionState, form: FormData): Promise<ActionState> {
  const staff = await requireStaff("superuser");
  return attempt(async () => {
    if (!await resetAuthenticator(staff.id, id(form, "personId"))) return refused;
    revalidatePath("/ops/people", "layout");
    return { ok: "Authenticator reset" };
  });
}

export async function setDeactivatedAction(_: ActionState, form: FormData): Promise<ActionState> {
  const staff = await requireStaff("people_manage");
  return attempt(async () => {
    const deactivated = choice(form, "change", "Change", ["deactivate", "reactivate"]) === "deactivate";
    if (!await setDeactivated(staff.id, id(form, "personId"), deactivated, text(form, "reason", "Reason", 500))) return supportRefused;
    revalidatePath("/ops/people", "layout");
    return {};
  });
}

export async function signOutEverywhereAction(_: ActionState, form: FormData): Promise<ActionState> {
  const staff = await requireStaff("people_manage");
  return attempt(async () => {
    if (!await signOutEverywhere(staff.id, id(form, "personId"))) return supportRefused;
    revalidatePath("/ops/people", "layout");
    return { ok: "Signed out on every device" };
  });
}

// Reports, removals and publishing rights

/** Runs a moderator's change, then loads every page again, because the article may be on any of them. */
async function moderate(form: FormData, work: (staffId: string, articleId: string) => Promise<string>): Promise<ActionState> {
  const staff = await requireStaff("articles_moderate");
  return attempt(async () => {
    const ok = await work(staff.id, id(form, "articleId"));
    revalidatePath("/", "layout");
    return { ok };
  });
}

export async function removeArticleAction(_: ActionState, form: FormData) {
  return moderate(form, async (staffId, articleId) => {
    await removeArticle(staffId, articleId, text(form, "reason", "Reason", 1000));
    tellAuthor(articleId, articleRemovedEmail);
    return "Article removed";
  });
}

export async function restoreArticleAction(_: ActionState, form: FormData) {
  return moderate(form, async (staffId, articleId) => {
    await restoreArticle(staffId, articleId);
    tellAuthor(articleId, articleRestoredEmail);
    return "Article restored";
  });
}

export async function dismissReportsAction(_: ActionState, form: FormData) {
  const state = await moderate(form, async (staffId, articleId) => {
    await dismissReports(staffId, articleId, text(form, "reports", "Reports", 4000).split(",").filter(isId));
    return "Reports dismissed";
  });
  if (state.error) return state;
  redirect(`/ops/reports?dismissed=${id(form, "articleId")}`);
}

export async function setAuthorTrustAction(_: ActionState, form: FormData): Promise<ActionState> {
  const staff = await requireStaff("articles_moderate");
  return attempt(async () => {
    await setAuthorTrust(staff.id, id(form, "authorId"), choice(form, "trust", "Publishing right", trustLevels));
    revalidatePath("/ops", "layout");
    return { ok: "Publishing rights saved" };
  });
}

// Topics

async function changeTopics(work: (staffId: string) => Promise<string | undefined>): Promise<ActionState> {
  const staff = await requireStaff("topics_manage");
  return attempt(async () => {
    const ok = await work(staff.id);
    revalidatePath("/", "layout");
    return { ok };
  });
}

export async function addTopicAction(_: ActionState, form: FormData) {
  return changeTopics(async (staffId) => {
    await addTopic(staffId, text(form, "name", "Name", 80));
    return "Topic added";
  });
}

export async function renameTopicAction(_: ActionState, form: FormData) {
  return changeTopics(async (staffId) => {
    await renameTopic(staffId, id(form, "topicId"), text(form, "name", "Name", 80));
    return "Name saved";
  });
}

export async function setTopicActiveAction(_: ActionState, form: FormData) {
  return changeTopics(async (staffId) => {
    await setTopicActive(staffId, id(form, "topicId"), choice(form, "active", "Choice", ["true", "false"]) === "true");
    return undefined;
  });
}

export async function moveTopicAction(_: ActionState, form: FormData) {
  return changeTopics(async (staffId) => {
    await moveTopic(staffId, id(form, "topicId"), choice(form, "direction", "Direction", ["up", "down"]));
    return undefined;
  });
}
