import type { MetadataRoute } from "next";
import { connection } from "next/server";

export default async function robots(): Promise<MetadataRoute.Robots> {
  await connection(); // The site's address is known only where it runs.
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/account", "/api/", "/assessments/", "/attempts/", "/certificates", "/learn", "/library", "/ops", "/reset-password", "/saved", "/studio", "/write"] },
    sitemap: new URL("/sitemap.xml", process.env.BETTER_AUTH_URL).toString(),
  };
}
