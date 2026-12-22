"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/auth/session";
import { choice, FieldError, id, isId, text, type ActionState } from "@/forms/fields";
import { consumeRateLimit } from "@/security/rate-limit";
import { requireStaff } from "@/staff/access";
import { issueCertificate, setRevoked } from "./service";

// Public endpoints. The service checks that the course is finished and belongs to the caller.

export async function issueCertificateAction(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const enrollmentId = form.get("enrollmentId");
  if (!await consumeRateLimit(`certificate:${user.id}`, 20, 60_000)) return { error: "Too many tries at once. Wait a minute and try again." };
  const result = isId(enrollmentId) ? await issueCertificate(user.id, enrollmentId) : { ok: false as const };
  if (!result.ok) {
    return { error: "unprintable" in result && result.unprintable
      ? `Certificates are in English and can’t show “${result.unprintable}”. Write your name in English letters under Account, then try again.`
      : "Finish the course to get its certificate." };
  }
  revalidatePath("/certificates");
  return {};
}

export async function setRevokedAction(_: ActionState, form: FormData): Promise<ActionState> {
  const staff = await requireStaff("certificates_manage");
  try {
    const revoked = choice(form, "change", "Change", ["revoke", "restore"]) === "revoke";
    if (!await setRevoked(staff.id, id(form, "certificateId"), revoked, text(form, "reason", "Reason", 500))) {
      return { error: "That change isn’t allowed, or someone already made it. Reload the page." };
    }
    revalidatePath("/ops/certificates", "layout");
    return { ok: revoked ? "Certificate revoked" : "Certificate restored" };
  } catch (error) {
    if (error instanceof FieldError) return { error: error.message };
    throw error;
  }
}
