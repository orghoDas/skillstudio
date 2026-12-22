import "server-only";

import { readFileSync } from "node:fs";
import path from "node:path";
import { create, type Font } from "fontkit";

const files = { regular: "Geist-Regular.ttf", bold: "Geist-Bold.ttf" } as const;

export const fontPath = (name: keyof typeof files) => path.join(process.cwd(), "node_modules/geist/dist/fonts/geist-sans", files[name]);

let bold: Font | undefined;

/** The characters a certificate can't show, or an empty string. Certificates are in English, so letters must be Latin. */
export function unprintable(text: string) {
  const font = (bold ??= create(readFileSync(fontPath("bold"))) as Font);
  const missing = [...text.normalize("NFC")].filter((character) =>
    (/\p{L}/u.test(character) && !/\p{Script=Latin}/u.test(character)) || !font.hasGlyphForCodePoint(character.codePointAt(0)!));
  return [...new Set(missing)].join("");
}
