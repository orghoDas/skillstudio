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

/** What a section is called until its author names it. */
export const newSection = "New section";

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

/** About 8,000 words, which is already a long section. */
export const maxSectionLength = 50_000;

export const plural = (count: number, word: string) => `${count.toLocaleString("en-US")} ${word}${count === 1 ? "" : "s"}`;
export const formatDate = (date: Date) => new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" }).format(date);

export const readingMinutes = (words: number) => Math.max(1, Math.round(words / 200));
/** Adds up what each section says, so an article never claims to be shorter than its parts. */
export const articleMinutes = (sections: { wordCount: number }[]) => Math.max(1, sections.reduce((sum, section) => sum + readingMinutes(section.wordCount), 0));

type Status = "draft" | "published" | "withdrawn" | "removed";
type State = "draft" | "in_review" | "published";

export const statusLabels = { draft: "Draft", published: "Published", withdrawn: "Taken down by its author", removed: "Removed by staff" } as const;
export const trustLabels = { new: "New, reviewed first", trusted: "Trusted, publishes directly", blocked: "Blocked from publishing" } as const;
export const reasonLabels = {
  spam: "Spam or advertising", copied: "Copied from someone else", wrong: "Dangerously wrong", harmful: "Hateful or harmful", private: "Someone’s private information", other: "Something else",
} as const;

/** One label for an article and its newest version. */
export function articleLabel(status: Status, state: State, feedback: string) {
  if (status === "removed") return "Removed by staff";
  const update = state === "in_review" ? "in review" : state === "published" ? "" : feedback ? "needs changes" : "draft";
  if (status === "draft") return update[0].toUpperCase() + update.slice(1);
  const label = status === "published" ? "Published" : "Taken down";
  return update ? `${label}, update ${state === "draft" && !feedback ? "started" : update}` : label;
}
