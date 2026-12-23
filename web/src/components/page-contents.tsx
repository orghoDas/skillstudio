import { ChevronRight } from "lucide-react";
import type { Heading } from "@/content/rehype";

function Links({ headings }: { headings: Heading[] }) {
  return <ul>{headings.map(({ id, text, depth }) => <li key={id} className={depth === 3 ? "deeper" : undefined}><a href={`#${id}`}>{text}</a></li>)}</ul>;
}

/** The headings of the text beside it. One heading isn't worth a list. */
export function PageContents({ headings }: { headings: Heading[] }) {
  if (headings.length < 2) return null;
  return (
    <nav className="page-contents" aria-labelledby="page-contents">
      <h2 id="page-contents">On this page</h2>
      <Links headings={headings} />
    </nav>
  );
}

/** The same list above the text, folded up, for windows without room beside it. */
export function FoldedContents({ headings }: { headings: Heading[] }) {
  if (headings.length < 2) return null;
  return (
    <details className="page-contents folded-contents">
      <summary><ChevronRight size={16} aria-hidden /> On this page</summary>
      <nav aria-label="On this page"><Links headings={headings} /></nav>
    </details>
  );
}
