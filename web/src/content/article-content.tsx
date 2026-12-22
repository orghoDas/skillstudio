import "server-only";

import type { Element } from "hast";
import { toString } from "hast-util-to-string";
import dockerfile from "highlight.js/lib/languages/dockerfile";
import elixir from "highlight.js/lib/languages/elixir";
import haskell from "highlight.js/lib/languages/haskell";
import http from "highlight.js/lib/languages/http";
import julia from "highlight.js/lib/languages/julia";
import latex from "highlight.js/lib/languages/latex";
import nginx from "highlight.js/lib/languages/nginx";
import powershell from "highlight.js/lib/languages/powershell";
import protobuf from "highlight.js/lib/languages/protobuf";
import scala from "highlight.js/lib/languages/scala";
import { common } from "lowlight";
import type { CSSProperties } from "react";
import Markdown, { type Components } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import { CodeBlock } from "@/components/code-block";
import { TableScroll } from "@/components/table-scroll";
import type { Database } from "@/db/client";
import { loadDiagrams, type Diagram } from "./diagrams";
import { imageSizes } from "./images";
import { codeMeta, findMedia, imageId, isDiagram } from "./markdown";
import { codeLines, collectHeadings, dropStyles, formulaFrames, imageFigures, lowerHeadings, type Heading } from "./rehype";

const languages = { ...common, dockerfile, elixir, haskell, http, julia, latex, nginx, powershell, protobuf, scala };

function DiagramFigure({ diagram, source, title, alt }: { diagram: Diagram | undefined; source: string; title?: string; alt?: string }) {
  if (!diagram || "error" in diagram) {
    return <div className="content-problem"><p>This diagram can’t be drawn.</p><pre tabIndex={0}>{diagram?.error ?? source}</pre></div>;
  }
  const name = title ?? alt ?? "Diagram";
  return (
    <figure className="diagram">
      <div className="diagram-frame" role="region" aria-label={name} tabIndex={0}>
        {/* eslint-disable-next-line @next/next/no-img-element -- an SVG at its own size needs no optimizing. */}
        <img src={`/diagrams/${diagram.hash}.svg`} alt={alt ?? name} width={diagram.width} height={diagram.height} loading="lazy" decoding="async" />
      </div>
      {title && <figcaption>{title}</figcaption>}
      <details><summary>View as text</summary><pre className="diagram-text" tabIndex={0}>{diagram.drawing ?? source}</pre></details>
    </figure>
  );
}

/** Tables ask for alignment with an inline style, which the security policy blocks. */
const aligned = (style?: CSSProperties) => style?.textAlign && style.textAlign !== "left" ? `align-${style.textAlign}` : undefined;

const languageOf = (code: Element) => {
  const names = code.properties.className;
  return Array.isArray(names) ? names.map(String).find((name) => name.startsWith("language-"))?.slice(9) : undefined;
};

/**
 * Turns a section's Markdown into a page. Readers, the author's preview and
 * reviewers all see this, so nothing looks different after it's published.
 */
export async function renderArticle(db: Pick<Database, "select" | "insert">, articleId: string, body: string) {
  const media = findMedia(body);
  const [diagrams, images] = [await loadDiagrams(db, media.diagrams.map((item) => item.source)), await imageSizes(db, articleId, media.images.map((item) => item.id))];
  const headings: Heading[] = [];

  const heading = (Tag: "h2" | "h3" | "h4" | "h5" | "h6"): Components["h2"] => function ArticleHeading({ node, id, children }) {
    return <Tag id={id}>{children}{id && id !== "footnote-label" && <a className="heading-link" href={`#${id}`} aria-label={`Link to “${node ? toString(node) : ""}”`}>#</a>}</Tag>;
  };
  const components: Components = {
    h2: heading("h2"), h3: heading("h3"), h4: heading("h4"), h5: heading("h5"), h6: heading("h6"),
    // Unsafe addresses arrive here empty.
    a: ({ node: _, href, children, ...rest }) => !href ? <>{children}</>
      : href.startsWith("#") || /^\/(?!\/)/.test(href) ? <a {...rest} href={href}>{children}</a>
      : <a href={href} rel="noopener noreferrer nofollow ugc" target="_blank">{children}</a>,
    img: ({ src, alt }) => {
      const id = imageId(src);
      const size = id && images.get(id);
      // eslint-disable-next-line @next/next/no-img-element -- already resized and re-encoded when uploaded.
      return size ? <img src={`/images/${id}`} alt={alt ?? ""} {...size} loading="lazy" decoding="async" /> : <span className="content-problem">Image not available{alt && `: ${alt}`}</span>;
    },
    pre: ({ node, children }) => {
      const code = node?.children[0];
      if (code?.type !== "element") return <pre tabIndex={0}>{children}</pre>;
      const [language, { title, alt }] = [languageOf(code), codeMeta(code.data?.meta)];
      if (isDiagram(language)) {
        const source = toString(code).replace(/\n$/, "");
        return <DiagramFigure diagram={diagrams.get(source)} source={source} title={title} alt={alt} />;
      }
      return <CodeBlock language={language} title={title} numbered={code.children.length > 1}>{children}</CodeBlock>;
    },
    table: ({ children }) => <TableScroll label="Table"><table>{children}</table></TableScroll>,
    th: ({ style, children }) => <th scope="col" className={aligned(style)}>{children}</th>,
    td: ({ style, children }) => <td className={aligned(style)}>{children}</td>,
  };

  // Called rather than rendered, so the headings are known by the time this returns.
  const content = Markdown({
    children: body, components,
    // Math always uses $$, because a single $ is common in shell code and prices.
    remarkPlugins: [remarkGfm, [remarkMath, { singleDollarTextMath: false }]],
    rehypePlugins: [
      lowerHeadings, [rehypeSlug, { prefix: "s-" }], collectHeadings(headings), imageFigures,
      [rehypeKatex, { output: "mathml", trust: false, strict: "ignore", maxExpand: 200, maxSize: 20 }], formulaFrames,
      [rehypeHighlight, { languages, plainText: ["mermaid", "text"] }], codeLines, dropStyles,
    ],
  });
  return { content, headings };
}
