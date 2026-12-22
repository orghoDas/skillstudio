/** Turns a title into part of an address. Titles without Latin letters fall back to a plain word. */
export function slugify(title: string, fallback: string) {
  return title.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 100).replace(/-+$/, "") || fallback;
}

/** Next.js serves these beneath an article, so a section can't use them. */
const reservedSections = new Set(["opengraph-image"]);

/** The section's address within its article, numbered if another section has it. */
export function sectionSlug(title: string, taken: Iterable<string>) {
  const used = new Set([...taken, ...reservedSections]);
  const base = slugify(title, "section");
  let slug = base;
  for (let number = 2; used.has(slug); number++) slug = `${base}-${number}`;
  return slug;
}

const reservedHandles = new Set([
  "about", "account", "admin", "administrator", "anonymous", "api", "article", "articles", "author", "authors", "editor", "help", "moderator",
  "new", "null", "official", "ops", "root", "security", "skillstudio", "staff", "support", "system", "topic", "topics", "undefined", "write",
]);

/** Why a handle can't be used, or null when it can. */
export function handleProblem(handle: string) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(handle) || handle.length < 3 || handle.length > 30) return "Use 3 to 30 lowercase letters and numbers, with single hyphens between them.";
  return reservedHandles.has(handle) ? "That handle isn’t available." : null;
}

/** Words a reader reads. Code counts, because people read it too, but diagram source doesn't. */
export function countWords(body: string) {
  return body.replace(/^(`{3,}|~{3,})[ \t]*mermaid\b[\s\S]*?^\1[ \t]*$/gm, "").match(/[\p{L}\p{N}][^\s]*/gu)?.length ?? 0;
}

export const readingMinutes = (words: number) => Math.max(1, Math.round(words / 200));
