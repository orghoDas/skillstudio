import type { Code, Image, Root } from "mdast";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { visit } from "unist-util-visit";

/** Reads what follows the language of a code block: title="…", alt="…" and {1,3-5} for marked lines. */
export function codeMeta(meta: string | null | undefined) {
  const value = (name: string) => meta?.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`))?.[1].trim() || undefined;
  const marked = new Set<number>();
  for (const part of meta?.match(/\{([\d,\s-]+)\}/)?.[1].split(",") ?? []) {
    const [from, to = from] = part.split("-").map(Number);
    for (let line = from; line <= Math.min(to, from + 1000); line++) marked.add(line);
  }
  return { title: value("title"), alt: value("alt"), marked };
}

export const isDiagram = (language: string | null | undefined) => language?.toLowerCase() === "mermaid";

const imagePath = /^\/images\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/;
/** The ID of an uploaded image, or undefined for any other address. */
export const imageId = (url: unknown) => typeof url === "string" ? url.match(imagePath)?.[1] : undefined;

const parser = unified().use(remarkParse).use(remarkGfm);

/** The diagrams, images and code samples in some Markdown, with the lines the first two start on. */
export function findMedia(body: string) {
  const root: Root = parser.parse(body);
  const diagrams: { source: string; alt?: string; line: number }[] = [];
  const images: { id?: string; alt: string; line: number }[] = [];
  let code = 0;
  const line = (node: Code | Image) => node.position?.start.line ?? 1;
  visit(root, "code", (node) => { if (!isDiagram(node.lang)) code += 1; else diagrams.push({ source: node.value, alt: codeMeta(node.meta).alt, line: line(node) }); });
  visit(root, "image", (node) => { images.push({ id: imageId(node.url), alt: node.alt?.trim() ?? "", line: line(node) }); });
  return { diagrams, images, code };
}
