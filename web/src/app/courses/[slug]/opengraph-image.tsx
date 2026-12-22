import { formatDuration, formatLevel } from "@/catalog/filters";
import { getPublicCourse } from "@/catalog/public-catalog";
import { describeStructure } from "@/components/course-map";
import { shareImage, shareSize } from "@/components/share-image";

export const alt = "What this SkillStudio course contains";
export const size = shareSize;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const course = await getPublicCourse((await params).slug);
  if (!course) return new Response(null, { status: 404 });
  return shareImage({
    keyword: "course", title: course.title,
    rows: [["topic", course.categoryName], ["level", formatLevel(course.level)], ["length", formatDuration(course.durationMinutes)], ["inside", describeStructure(course.structure)]],
  });
}
