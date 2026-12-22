import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { publishedCourses } from "@/catalog/public-catalog";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const url = (path: string) => new URL(path, process.env.BETTER_AUTH_URL).toString();
  const courses = await publishedCourses();
  return [
    ...["/", "/courses", "/verify"].map((path) => ({ url: url(path) })),
    ...courses.map(({ slug, publishedAt }) => ({ url: url(`/courses/${slug}`), lastModified: publishedAt ?? undefined })),
  ];
}
