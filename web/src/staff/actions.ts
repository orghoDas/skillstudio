"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { AuthoringError, decideReview } from "@/authoring/service";
import { permissions, userRole } from "@/db/schema";
import { choice, FieldError, id, text, type ActionState } from "@/forms/fields";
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
    if (error instanceof FieldError || error instanceof AuthoringError) return { error: error.message };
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

export async function decideReviewAction(_: ActionState, form: FormData): Promise<ActionState> {
  const staff = await requireStaff("reviews_decide");
  const state = await attempt(async () => {
    const versionId = id(form, "versionId");
    const submittedAt = text(form, "submittedAt", "Submission", 40);
    const publish = choice(form, "decision", "Decision", ["publish", "return"]) === "publish";
    await decideReview(staff.id, versionId, submittedAt, publish ? { publish } : { publish, feedback: text(form, "feedback", "Feedback", 2000) });
    return {};
  });
  if (state.error) return state;
  revalidatePath("/", "layout");
  redirect("/ops/reviews");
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
