import { findArticles } from "@/articles/public";
import { database } from "@/db/client";

export const dynamic = "force-dynamic";

const escapes: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
/** Also drops the control characters XML can't hold, even escaped. */
const xml = (value: string) => value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/[&<>"]/g, (character) => escapes[character]);

/** The newest articles, for feed readers. */
export async function GET() {
  const items = await findArticles(database(), { limit: 30 });
  const url = (path: string) => xml(new URL(path, process.env.BETTER_AUTH_URL).toString());
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
<channel>
<title>SkillStudio</title>
<link>${url("/")}</link>
<description>Deep dives, one section at a time.</description>
<language>en</language>
<atom:link href="${url("/feed.xml")}" rel="self" type="application/rss+xml"/>
${items.map((article) => `<item>
<title>${xml(article.title)}</title>
<link>${url(`/articles/${article.slug}`)}</link>
<guid isPermaLink="false">${article.id}</guid>
<pubDate>${article.published.toUTCString()}</pubDate>
<dc:creator>${xml(article.author)}</dc:creator>
<category>${xml(article.topic)}</category>
<description>${xml(article.summary)}</description>
</item>`).join("\n")}
</channel>
</rss>
`, { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=600" } });
}
