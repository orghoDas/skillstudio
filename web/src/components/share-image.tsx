import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";

export const shareSize = { width: 1200, height: 630 };

export async function imageFonts() {
  const read = (name: string) => readFile(path.join(process.cwd(), "src/fonts", `JetBrainsMono-${name}.ttf`));
  const [regular, bold] = await Promise.all([read("Regular"), read("Bold")]);
  return [
    { name: "Code", data: regular, weight: 400 as const, style: "normal" as const },
    { name: "Code", data: bold, weight: 700 as const, style: "normal" as const },
  ];
}

const grey = "#a6a6a6";

/** The picture shown when a link to the site is shared: an article, or the site itself, as source. */
export async function shareImage({ keyword, title, rows }: { keyword?: string; title: string; rows: [string, string][] }) {
  const titleSize = title.length > 40 ? 52 : title.length > 22 ? 64 : 88;
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#000", color: "#fff", fontFamily: "Code" }}>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 80px" }}>
        {keyword && <div style={{ fontSize: 34, color: grey }}>{keyword}</div>}
        <div style={{ fontSize: titleSize, fontWeight: 700, letterSpacing: "-0.04em", lineHeight: 1.1, marginTop: 8 }}>{title}</div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 36, fontSize: 32, lineHeight: 1.5 }}>
          {rows.map(([name, value]) => <div key={name} style={{ display: "flex" }}><span style={{ width: 210, flexShrink: 0, color: grey }}>{name}</span><span style={{ fontWeight: 700 }}>{value}</span></div>)}
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", padding: "18px 80px", background: "#fff", color: "#000", fontSize: 28, fontWeight: 700 }}><span>SkillStudio</span><span>Free</span></div>
    </div>,
    { ...shareSize, fonts: await imageFonts() },
  );
}
