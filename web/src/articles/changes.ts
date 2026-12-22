import { structuredPatch } from "diff";
import type { ArticleCopy } from "@/db/schema";

type Line = { kind: "added" | "removed" | "same"; text: string };
export type Change = { title: string; note: string; /** Runs of lines around each change. Missing when the text is too different to compare. */ hunks?: Line[][] };

const kinds = { "+": "added", "-": "removed", " ": "same" } as const;

function compare(before: string, after: string) {
  // Gives up on huge rewrites rather than holding the page.
  const patch = structuredPatch("", "", `${before}\n`, `${after}\n`, undefined, undefined, { context: 2, timeout: 400 });
  return patch?.hunks.map((hunk) => hunk.lines.flatMap((line): Line[] => line[0] in kinds ? [{ kind: kinds[line[0] as keyof typeof kinds], text: line.slice(1) }] : []));
}

/** What an author changed between two versions, section by section. Sections are matched by key, so a rename isn't a new section. */
export function articleChanges(before: ArticleCopy, after: ArticleCopy): Change[] {
  const changes: Change[] = [];
  if (before.title !== after.title || before.summary !== after.summary) {
    changes.push({ title: "Title and summary", note: "Changed", hunks: compare(`${before.title}\n${before.summary}`, `${after.title}\n${after.summary}`) });
  }
  const old = new Map(before.sections.map((section) => [section.key, section]));
  for (const section of after.sections) {
    const was = old.get(section.key);
    if (!was) changes.push({ title: section.title, note: "New section", hunks: compare("", section.body) });
    else if (was.title !== section.title || was.body !== section.body) {
      changes.push({ title: section.title, note: was.title === section.title ? "Changed" : `Renamed from “${was.title}”`, hunks: was.body === section.body ? [] : compare(was.body, section.body) });
    }
  }
  const kept = new Set(after.sections.map((section) => section.key));
  for (const section of before.sections) if (!kept.has(section.key)) changes.push({ title: section.title, note: "Section deleted", hunks: compare(section.body, "") });
  const order = (sections: { key: string }[], other: Set<string>) => sections.filter(({ key }) => other.has(key)).map(({ key }) => key).join();
  if (order(before.sections, kept) !== order(after.sections, new Set(old.keys()))) changes.push({ title: "Order of sections", note: "Changed", hunks: [] });
  return changes;
}
