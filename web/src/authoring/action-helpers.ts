import "server-only";

import { revalidatePath } from "next/cache";
import { currentUser } from "@/auth/session";
import { choice, FieldError, type ActionState } from "@/forms/fields";
import { consumeRateLimit } from "@/security/rate-limit";
import { AuthoringError } from "./service";

/** Runs an instructor's change and turns expected refusals into messages. */
export async function author(work: (userId: string) => Promise<ActionState>): Promise<ActionState> {
  const user = await currentUser();
  if (!user) return { error: "Your session ended. Sign in again in another tab, then retry." };
  if (!await consumeRateLimit(`authoring:${user.id}`, 120, 60_000)) return { error: "Too many changes at once. Wait a minute and try again." };
  try {
    return await work(user.id);
  } catch (error) {
    if (error instanceof FieldError || error instanceof AuthoringError) return { error: error.message };
    throw error;
  }
}

export const direction = (form: FormData) => choice(form, "direction", "Direction", ["up", "down"]);

export function refresh(courseId: string) {
  revalidatePath("/studio");
  revalidatePath(`/studio/${courseId}`);
  return courseId;
}
