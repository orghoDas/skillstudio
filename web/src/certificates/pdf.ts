import "server-only";

import PDFDocument from "pdfkit";
import { qrPath } from "@/security/qr";
import { formatCode, formatDate } from "./code";
import { fontPath } from "./fonts";

type Details = { learnerName: string; courseTitle: string; completedAt: Date; issuedAt: Date; code: string; url: string };

const [width, height] = [841.89, 595.28]; // A4 landscape
const margin = 72;
const ink = "#102725";
const muted = "#4d5f66";
const accent = "#0f766e";

/** Draws a certificate. The same record always gives the same page, so no file is stored. */
export function certificatePdf(details: Details) {
  const doc = new PDFDocument({
    size: [width, height], margin: 0, font: fontPath("regular"), lang: "en", displayTitle: true,
    info: { Title: `SkillStudio certificate: ${details.courseTitle}`, Author: "SkillStudio", CreationDate: details.issuedAt },
  });
  const chunks: Buffer[] = [];
  const finished = new Promise<Buffer<ArrayBuffer>>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk)).on("end", () => resolve(Buffer.concat(chunks))).on("error", reject);
  });
  doc.registerFont("regular", fontPath("regular")).registerFont("bold", fontPath("bold"));

  /** Writes centered lines, shrinking long text until it fits on two. Returns the next free position. */
  function centered(input: string, top: number, { size, font = "regular", color = ink }: { size: number; font?: "regular" | "bold"; color?: string }) {
    const text = input.normalize("NFC").trim();
    // A word too long for any line is broken up.
    const words = text.split(/\s+/).flatMap((word) => word.match(/.{1,40}/gu) ?? []);
    const measure = (value: string) => doc.font(font).fontSize(size).widthOfString(value);
    const wrap = () => words.reduce<string[]>((lines, word) => {
      const joined = lines.length ? `${lines.at(-1)} ${word}` : word;
      if (lines.length && measure(joined) <= width - margin * 2) lines[lines.length - 1] = joined;
      else lines.push(word);
      return lines;
    }, []);
    let lines = wrap();
    while (size > 7 && (lines.length > 2 || lines.some((line) => measure(line) > width - margin * 2))) {
      size -= 1;
      lines = wrap();
    }
    for (const line of lines) {
      doc.font(font).fontSize(size).fillColor(color).text(line, (width - measure(line)) / 2, top, { lineBreak: false });
      top += size * 1.35;
    }
    return top;
  }

  doc.rect(0, 0, width, height).fill("#ffffff");
  doc.rect(28, 28, width - 56, height - 56).lineWidth(1).stroke(accent);
  centered("SkillStudio", 72, { size: 16, font: "bold", color: accent });
  centered("Certificate of completion", 122, { size: 30, font: "bold" });
  centered("This certifies that", 188, { size: 13, color: muted });
  let y = centered(details.learnerName, 212, { size: 36, font: "bold" });
  y = centered("finished the course", y + 12, { size: 13, color: muted });
  centered(details.courseTitle, y + 8, { size: 24, font: "bold" });

  const bottom = height - 138;
  const { size: cells, path } = qrPath(details.url);
  doc.save().translate(width - margin - 76, bottom).scale(76 / cells).path(path).fill(ink).restore();
  const line = (label: string, value: string, top: number) => {
    doc.font("regular").fontSize(9).fillColor(muted).text(label, margin, top, { lineBreak: false });
    doc.font("regular").fontSize(11).fillColor(ink).text(value, margin + 74, top - 2, { lineBreak: false });
  };
  line("Finished on", formatDate(details.completedAt), bottom + 8);
  line("Certificate", formatCode(details.code), bottom + 30);
  line("Verify at", details.url, bottom + 52);
  doc.end();
  return finished;
}
