import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { publicAddresses } from "@/articles/public";
import { publishedCourses } from "@/catalog/public-catalog";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const url = (path: string) => new URL(path, process.env.BETTER_AUTH_URL).toString();
  const [articles, courses] = await Promise.all([publicAddresses(), publishedCourses()]);
  return [
    ...["/", "/articles", "/courses", "/verify"].map((path) => ({ url: url(path) })),
    ...articles.map(({ path, updated }) => ({ url: url(path), lastModified: updated ?? undefined })),
    ...courses.slice(0, 3_000).map(({ slug, publishedAt }) => ({ url: url(`/courses/${slug}`), lastModified: publishedAt ?? undefined })),
  ];
}
