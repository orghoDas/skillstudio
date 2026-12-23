import "server-only";

import { createHash } from "node:crypto";
import mermaid from "@mermaid-js/mermaid-base";
import { inArray, sql } from "drizzle-orm";
import { database, type Database } from "@/db/client";
import { diagrams } from "@/db/schema";

export const maxDiagramSource = 10_000;
export const maxDiagrams = 30;
const maxSvg = 1_500_000;

// Every character of the site's typeface is 600 thousandths of an em wide, which is "go" in the table's base 36.
const advances = (count: number) => "go".repeat(count);
const code = { format: 1, family: "JetBrains Mono", ascent: 1020, descent: 300, lineGap: 0, regular: advances(191) } as const;

const numbered = (names: string[], count: number, value: (index: number) => string) =>
  Object.fromEntries(names.flatMap((name) => Array.from({ length: count }, (_, index) => [`${name}${index}`, value(index)])));
// Branches of a git graph differ by brightness. All are light enough for black labels.
const greys = ["#ffffff", "#a6a6a6", "#d0d0d0", "#8a8a8a"];

let ready: Promise<void> | undefined;

/** Loads the diagram types on first use. A page without diagrams never pays for them. */
function prepare() {
  ready ??= (async () => {
    mermaid.initialize({
      securityLevel: "strict",
      maxTextSize: maxDiagramSource,
      theme: "base",
      fontFamily: '"JetBrains Mono", ui-monospace, Menlo, Consolas, monospace',
      fontTables: [code],
      themeVariables: {
        darkMode: true, background: "#000000", primaryColor: "#1a1a1a", primaryTextColor: "#ffffff", primaryBorderColor: "#ffffff",
        secondaryColor: "#0b0b0b", tertiaryColor: "#0b0b0b", lineColor: "#a6a6a6", textColor: "#e8e8e8", edgeLabelBackground: "#000000",
        signalColor: "#a6a6a6", signalTextColor: "#ffffff", actorTextColor: "#ffffff",
        noteBkgColor: "#1a1a1a", noteTextColor: "#ffffff", noteBorderColor: "#767676",
        ...numbered(["git"], 8, (index) => greys[index % greys.length]), ...numbered(["gitBranchLabel"], 8, () => "#000000"),
        ...numbered(["cScale"], 12, () => "#6a6a6a"), ...numbered(["cScaleLabel", "cScaleInv"], 12, () => "#ffffff"),
      },
    });
    await mermaid.registerPlugins([
      { id: "flowchart", loader: () => import("@mermaid-js/diagram-flowchart"), ascii: () => import("@mermaid-js/diagram-flowchart/ascii") },
      { id: "sequence", loader: () => import("@mermaid-js/diagram-sequence"), ascii: () => import("@mermaid-js/diagram-sequence/ascii") },
      { id: "class", loader: () => import("@mermaid-js/diagram-class"), ascii: () => import("@mermaid-js/diagram-class/ascii") },
      { id: "state", loader: () => import("@mermaid-js/diagram-state"), ascii: () => import("@mermaid-js/diagram-state/ascii") },
      { id: "er", loader: () => import("@mermaid-js/diagram-er"), ascii: () => import("@mermaid-js/diagram-er/ascii") },
      { id: "architecture", loader: () => import("@mermaid-js/diagram-architecture"), ascii: () => import("@mermaid-js/diagram-architecture/ascii") },
      { id: "gantt", loader: () => import("@mermaid-js/diagram-gantt"), ascii: () => import("@mermaid-js/diagram-gantt/ascii") },
      { id: "timeline", loader: () => import("@mermaid-js/diagram-timeline"), ascii: () => import("@mermaid-js/diagram-timeline/ascii") },
      { id: "mindmap", loader: () => import("@mermaid-js/diagram-mindmap"), ascii: () => import("@mermaid-js/diagram-mindmap/ascii") },
      { id: "gitGraph", loader: () => import("@mermaid-js/diagram-gitgraph"), ascii: () => import("@mermaid-js/diagram-gitgraph/ascii") },
    ]);
  })().catch((error: unknown) => { ready = undefined; throw error; });
  return ready;
}

/** Part of every drawing's name. Raise it after changing how diagrams look, and all of them are drawn again. */
const look = 2;
const hashOf = (source: string) => createHash("sha256").update(`${look}\n${source}`).digest("hex");

/** Square corners everywhere, and a black edge around messages so lines don't run through the words. */
const restyle = (svg: string) => svg
  .replace(/<rect[^>]*>/g, (rect) => /class="actor"|fill="var\(--_feb\)"/.test(rect) ? rect.replace(/ r[xy]="[^"]*"/g, "") : rect)
  .replaceAll('<text class="messageText"', '<text class="messageText" stroke="#000000" stroke-width="8" stroke-linejoin="round" paint-order="stroke"');

export type Diagram = { hash: string; width: number; height: number; drawing: string | null } | Mistake;
/** `line` counts from the first line of the diagram. */
type Mistake = { error: string; summary: string; line?: number };

const mistake = (summary: string): Mistake => ({ error: summary, summary });

async function draw(source: string): Promise<typeof diagrams.$inferInsert | Mistake> {
  if (source.length > maxDiagramSource) return mistake(`A diagram can have up to ${maxDiagramSource.toLocaleString("en-US")} characters.`);
  await prepare();
  const hash = hashOf(source);
  try {
    const { svg, width, height } = await mermaid.render(`d${hash.slice(0, 12)}`, source);
    if (svg.length > maxSvg) return mistake("This diagram is too large. Split it into smaller ones.");
    // Some diagrams have no text form, which only means the page shows the source instead.
    const drawing = await mermaid.render("text", source, { format: "ascii" }).then((result) => result.text, () => null);
    return { hash, svg: restyle(svg), drawing, width: Math.ceil(width), height: Math.ceil(height) };
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 600) : "This diagram can’t be drawn.";
    if (/^(No diagram type detected|Diagram type )/.test(message)) return { ...mistake("Start with a kind of diagram we can draw, such as flowchart LR or sequenceDiagram. The Diagram button has them all."), line: 1 };
    const place = message.match(/^Error at line (\d+), column \d+: (.+)/);
    return { error: message, summary: place?.[2] ?? message.split("\n")[0], line: place ? Number(place[1]) : undefined };
  }
}

/** Finds or draws each diagram. The result is keyed by source; one with a mistake says what it is. */
export async function loadDiagrams(db: Pick<Database, "select" | "insert">, sources: string[]) {
  const wanted = [...new Set(sources)];
  const result = new Map<string, Diagram>(wanted.slice(maxDiagrams).map((source) => [source, mistake(`A section can have up to ${maxDiagrams} diagrams.`)]));
  const allowed = wanted.slice(0, maxDiagrams);
  if (!allowed.length) return result;
  const saved = await db.select({ hash: diagrams.hash, width: diagrams.width, height: diagrams.height, drawing: diagrams.drawing })
    .from(diagrams).where(inArray(diagrams.hash, allowed.map(hashOf)));
  for (const source of allowed) {
    let found: Diagram | undefined = saved.find((row) => row.hash === hashOf(source));
    if (!found) {
      const drawn = await draw(source);
      if (!("error" in drawn)) await db.insert(diagrams).values(drawn).onConflictDoNothing();
      found = "error" in drawn ? drawn : { hash: drawn.hash, width: drawn.width, height: drawn.height, drawing: drawn.drawing ?? null };
    }
    result.set(source, found);
  }
  return result;
}

/** Keeps a published article's drawings, so an upgrade of Mermaid can't change them. */
export async function keepDiagrams(db: Pick<Database, "select" | "insert" | "update">, sources: string[]) {
  if (!sources.length) return;
  await loadDiagrams(db, sources);
  await db.update(diagrams).set({ published: true }).where(inArray(diagrams.hash, sources.map(hashOf)));
}

/** Every pause while typing a diagram can leave a drawing behind. */
export const clearDraftDiagrams = () => database().execute(sql`
  delete from ${diagrams} where ${diagrams.hash} in (
    select hash from ${diagrams} where not published and created_at < now() - interval '7 days' limit 100 for update skip locked)`);
