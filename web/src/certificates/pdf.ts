import "server-only";

import PDFDocument from "pdfkit";
import { qrPath } from "@/security/qr";
import { formatCode, formatDate } from "./code";
import { fontPath } from "./fonts";

type Details = { learnerName: string; courseTitle: string; completedAt: Date; issuedAt: Date; code: string; url: string };

const [width, height] = [841.89, 595.28]; // A4 landscape
const margin = 64;
const ink = "#000000";
const muted = "#555555";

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

  /** Writes lines from the left margin, shrinking long text until it fits on two. Returns the next free position. */
  function write(input: string, top: number, { size, font = "regular", color = ink }: { size: number; font?: "regular" | "bold"; color?: string }) {
    const text = input.normalize("NFC").trim();
    const room = width - margin * 2;
    // A word too long for any line is broken up.
    const words = text.split(/\s+/).flatMap((word) => word.match(/.{1,40}/gu) ?? []);
    const measure = (value: string) => doc.font(font).fontSize(size).widthOfString(value);
    const wrap = () => words.reduce<string[]>((lines, word) => {
      const joined = lines.length ? `${lines.at(-1)} ${word}` : word;
      if (lines.length && measure(joined) <= room) lines[lines.length - 1] = joined;
      else lines.push(word);
      return lines;
    }, []);
    let lines = wrap();
    while (size > 7 && (lines.length > 2 || lines.some((line) => measure(line) > room))) {
      size -= 1;
      lines = wrap();
    }
    for (const line of lines) {
      doc.font(font).fontSize(size).fillColor(color).text(line, margin, top, { lineBreak: false });
      top += size * 1.3;
    }
    return top;
  }

  doc.rect(0, 0, width, height).fill("#ffffff");
  // A solid bar along the top, with the issuer in it, as on the site.
  doc.rect(0, 0, width, 44).fill(ink);
  doc.font("bold").fontSize(15).fillColor("#ffffff").text("SkillStudio", margin, 13, { lineBreak: false });
  const heading = "Certificate of completion";
  doc.font("regular").fontSize(12).text(heading, width - margin - doc.widthOfString(heading), 15, { lineBreak: false });

  let y = write(details.learnerName, 104, { size: 46, font: "bold" });
  y = write("finished the course", y + 14, { size: 15, color: muted });
  write(details.courseTitle, y + 12, { size: 30, font: "bold" });

  const bottom = height - 158;
  doc.moveTo(margin, bottom - 22).lineTo(width - margin, bottom - 22).lineWidth(1).stroke(ink);
  const { size: cells, path } = qrPath(details.url);
  doc.save().translate(width - margin - 96, bottom).scale(96 / cells).path(path).fill(ink).restore();
  const line = (label: string, value: string, top: number) => {
    doc.font("regular").fontSize(11).fillColor(muted).text(label, margin, top, { lineBreak: false });
    doc.font("bold").fontSize(11).fillColor(ink).text(value, margin + 90, top, { lineBreak: false });
  };
  line("finished", formatDate(details.completedAt), bottom);
  line("code", formatCode(details.code), bottom + 26);
  doc.font("regular").fontSize(11).fillColor(muted).text("Check this certificate by scanning the code or opening", margin, bottom + 58, { lineBreak: false });
  // A long address shrinks to stay clear of the code beside it.
  let small = 11;
  while (small > 6 && doc.font("bold").fontSize(small).widthOfString(details.url) > width - margin * 2 - 116) small -= .5;
  doc.font("bold").fontSize(small).fillColor(ink).text(details.url, margin, bottom + 76, { lineBreak: false });
  doc.end();
  return finished;
}
