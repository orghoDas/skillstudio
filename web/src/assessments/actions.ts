"use server";

import { revalidatePath } from "next/cache";
import { currentUser, requireUser } from "@/auth/session";
import { isId, type ActionState } from "@/forms/fields";
import { consumeRateLimit } from "@/security/rate-limit";
import { saveAnswers, startAttempt, submitAttempt } from "./service";

// Public endpoints. The service checks enrollment, lesson order, attempt limits
// and deadlines, and ignores answers that don't fit the questions.

const allowed = (userId: string) => consumeRateLimit(`assessment:${userId}`, 120, 60_000);

export async function startAttemptAction(_: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const assessmentId = form.get("assessmentId");
  if (!await allowed(user.id)) return { error: "Too many tries at once. Wait a minute and try again." };
  if (!isId(assessmentId) || !await startAttempt(user.id, assessmentId)) return { error: "You can’t start this right now. Reload the page to see why." };
  revalidatePath(`/assessments/${assessmentId}`);
  return {};
}

export type SaveResult = "saved" | "over" | "retry";

export async function saveAnswersAction(attemptId: string, answers: Record<string, number>): Promise<SaveResult> {
  const user = await currentUser();
  if (!user || !await allowed(user.id)) return "retry";
  return await saveAnswers(user.id, attemptId, answers) ? "saved" : "over";
}

export async function submitAttemptAction(attemptId: string, answers: Record<string, number>): Promise<ActionState> {
  const user = await currentUser();
  if (!user) return { error: "Your session ended. Sign in again in another tab, then submit." };
  if (!await allowed(user.id)) return { error: "Too many tries at once. Wait a minute and submit again." };
  if (!await submitAttempt(user.id, attemptId, answers)) return { error: "This attempt isn’t available to you." };
  return {};
}
