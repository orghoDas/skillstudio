import { requireOwnedCourse } from "@/authoring/page-access";
import { learnersCsv } from "@/authoring/reports";
import { consumeRateLimit } from "@/security/rate-limit";

export async function GET(_: Request, { params }: { params: Promise<{ courseId: string }> }) {
  const { course } = await requireOwnedCourse((await params).courseId);
  const headers = { "Cache-Control": "private, no-store" };
  if (!await consumeRateLimit(`export:${course.ownerId}`, 10, 60_000)) return new Response("Too many exports. Wait a minute and try again.", { status: 429, headers });
  return new Response(await learnersCsv(course.id), {
    headers: { ...headers, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${course.slug}-learners.csv"` },
  });
}
