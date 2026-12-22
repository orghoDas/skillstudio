import { redirect } from "next/navigation";
import { currentUser } from "@/auth/session";
import { resumeLessonId } from "@/learning/service";

/** Sends a learner to their next lesson in a course. */
export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) redirect("/learn");
  const user = await currentUser();
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(`/learn/${slug}`)}`);
  const lessonId = await resumeLessonId(user.id, slug);
  redirect(lessonId ? `/courses/${slug}/lessons/${lessonId}` : `/courses/${slug}`);
}
