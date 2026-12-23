import type { Element, ElementContent, Root } from "hast";
import { toString } from "hast-util-to-string";
import { visit } from "unist-util-visit";
import { codeMeta } from "./markdown";

export type Heading = { id: string; text: string; depth: 2 | 3 };

/** The page title is the only h1, so an author's own become h2. */
export const lowerHeadings = () => (tree: Root) => visit(tree, "element", (node) => { if (node.tagName === "h1") node.tagName = "h2"; });

/** Lists the headings that "On this page" shows. Runs after rehype-slug has given them IDs. */
export const collectHeadings = (into: Heading[]) => () => (tree: Root) => visit(tree, "element", (node) => {
  const id = node.properties.id;
  if ((node.tagName === "h2" || node.tagName === "h3") && typeof id === "string" && id !== "footnote-label") into.push({ id, text: toString(node), depth: node.tagName === "h2" ? 2 : 3 });
});

const text = (value: string): ElementContent => ({ type: "text", value });

/** The source line each block starts on, in page order, so a preview can follow the text. */
export const blockLines = (into: number[]) => () => (tree: Root) => {
  for (const node of tree.children) if (node.type === "element") into.push(node.position?.start.line ?? Infinity);
};

/** Splits highlighted code into lines, closing and reopening any element that spans several. */
function splitLines(nodes: ElementContent[]): ElementContent[][] {
  const lines: ElementContent[][] = [[]];
  for (const node of nodes) {
    const pieces = node.type === "text" ? node.value.split("\n").map((part) => part ? [text(part)] : [])
      : node.type === "element" ? splitLines(node.children).map((children) => children.length ? [{ ...node, children }] : []) : [];
    pieces.forEach((piece, index) => {
      if (index) lines.push([]);
      lines.at(-1)!.push(...piece);
    });
  }
  return lines;
}

/** Puts each line of a code block in its own element, for line numbers and marked lines. */
export const codeLines = () => (tree: Root) => visit(tree, "element", (node, _, parent) => {
  if (node.tagName !== "code" || parent?.type !== "element" || parent.tagName !== "pre") return;
  const { marked } = codeMeta(node.data?.meta);
  const lines = splitLines(node.children);
  if (lines.length > 1 && !lines.at(-1)!.length) lines.pop();
  node.children = lines.map((children, index): Element => ({
    type: "element", tagName: marked.has(index + 1) ? "mark" : "span", properties: { className: ["code-line"] }, children: [...children, text("\n")],
  }));
});

/** A paragraph that holds only images becomes figures, with the title as a caption. */
export const imageFigures = () => (tree: Root) => visit(tree, "element", (node, index, parent) => {
  if (node.tagName !== "p" || !parent || index === undefined) return;
  const content = node.children.filter((child) => child.type !== "text" || child.value.trim());
  const images = content.filter((child) => child.type === "element" && child.tagName === "img") as Element[];
  if (!images.length || images.length !== content.length) return;
  parent.children.splice(index, 1, ...images.map(({ properties: { title, ...properties }, ...image }): Element => ({
    type: "element", tagName: "figure", properties: {}, position: image.position,
    children: [{ ...image, properties }, ...(title ? [{ type: "element", tagName: "figcaption", properties: {}, children: [text(String(title))] } as Element] : [])],
  })));
  return index + images.length;
});

/** A formula on its own lines scrolls sideways when it doesn't fit, so the keyboard must be able to reach it. */
export const formulaFrames = () => (tree: Root) => visit(tree, "element", (node, _index, parent) => {
  if (node.tagName !== "math" || node.properties.display !== "block" || parent?.type !== "element") return;
  Object.assign(parent.properties, { role: "region", ariaLabel: "Formula", tabIndex: 0 });
});

/** Numbers the tables and says which heading each is under, so they don't all sound the same. */
export const nameTables = () => (tree: Root) => {
  let [count, heading] = [0, ""];
  visit(tree, "element", (node) => {
    if (/^h[2-6]$/.test(node.tagName)) heading = toString(node);
    if (node.tagName === "table") node.properties.ariaLabel = `Table ${++count}${heading && `, ${heading}`}`;
  });
};

/** Inline styles, such as table alignment and math errors, are blocked by the security policy. */
export const dropStyles = () => (tree: Root) => visit(tree, "element", (node) => { delete node.properties.style; });
