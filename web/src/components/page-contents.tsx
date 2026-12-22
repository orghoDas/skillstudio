import type { Heading } from "@/content/rehype";

/** The headings of the text beside it. One heading isn't worth a list. */
export function PageContents({ headings }: { headings: Heading[] }) {
  if (headings.length < 2) return null;
  return (
    <nav className="page-contents" aria-labelledby="page-contents">
      <h2 id="page-contents">On this page</h2>
      <ul>{headings.map(({ id, text, depth }) => <li key={id} className={depth === 3 ? "deeper" : undefined}><a href={`#${id}`}>{text}</a></li>)}</ul>
    </nav>
  );
}
