import type { PublicArticle } from "@/articles/public";
import { plural } from "@/articles/text";

type Sections = PublicArticle["sections"];
const shown = 12;

/** What an article contains, in one phrase. */
export function describeArticle(sections: Sections) {
  const sum = (name: "diagramCount" | "codeCount") => sections.reduce((total, section) => total + section[name], 0);
  const [diagrams, code] = [sum("diagramCount"), sum("codeCount")];
  return new Intl.ListFormat("en-GB").format([plural(sections.length, "section"), diagrams && plural(diagrams, "diagram"), code && plural(code, "code sample")].filter((part) => typeof part === "string"));
}

/** What the marks of a map mean, naming only the ones it has. */
export function describeMap(sections: Sections) {
  const has = (name: "diagramCount" | "codeCount") => sections.some((section) => section[name]);
  const marks = [has("codeCount") && "short lines are code", has("diagramCount") && "boxes are diagrams"].filter(Boolean);
  return `Bright lines are sections${marks.map((part) => `, ${part}`).join("")}.`;
}

/**
 * An article as a code minimap: a bright line for each section's title, grey lines for
 * its text by length, short indented ones for code, and a box where there are diagrams.
 * With `read`, sections someone has read are filled and the rest are outlined.
 */
export function ArticleMap({ sections, read }: { sections: Sections; read?: ReadonlySet<string> }) {
  const marks: React.ReactNode[] = [];
  let y = 2;
  for (const section of sections.slice(0, shown)) {
    const done = !read || read.has(section.key);
    const bar = (key: string, x: number, width: number) => {
      marks.push(<rect key={`${section.key}${key}`} className={read ? done ? "map-done" : "map-open" : "map-text"} x={x + .5} y={y + .5} width={width} height={4} />);
      y += 10;
    };
    marks.push(<rect key={section.key} className="map-title" x={0} y={y} width={Math.min(110, 24 + section.title.length * 3)} height={4} />);
    y += 10;
    const lines = Math.min(5, Math.max(1, Math.round(section.wordCount / 200)));
    for (let line = 0; line < lines; line++) bar(`text${line}`, 12, line === lines - 1 ? 40 + section.wordCount % 70 : 146 - (line * 37) % 24);
    if (section.codeCount) { bar("code1", 28, 62); bar("code2", 40, 44); }
    if (section.diagramCount) {
      marks.push(<rect key={`${section.key}diagram`} className={read && done ? "map-done" : "map-diagram"} x={12.5} y={y + .5} width={54} height={16} />);
      y += 23;
    }
    y += 5;
  }
  return <svg className="article-map" preserveAspectRatio="xMinYMin" viewBox={`0 0 160 ${Math.max(y, 24)}`} aria-hidden focusable="false">{marks}</svg>;
}
