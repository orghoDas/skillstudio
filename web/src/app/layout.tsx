import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { SiteFrame } from "@/components/site-frame";
import "./globals.css";

// Headings, code and controls.
const code = localFont({
  src: [{ path: "../fonts/jetbrains-mono-latin.woff2", style: "normal" }],
  weight: "100 800", variable: "--font-code", display: "swap", fallback: ["ui-monospace", "Menlo", "Consolas", "monospace"], adjustFontFallback: false,
});
// Loaded only when a page uses them.
const codeItalic = localFont({
  src: [{ path: "../fonts/jetbrains-mono-italic-latin.woff2", style: "italic" }],
  weight: "100 800", variable: "--font-code-italic", display: "swap", preload: false, adjustFontFallback: false,
});
const codeExtended = localFont({
  src: [{ path: "../fonts/jetbrains-mono-latin-ext.woff2", style: "normal" }],
  weight: "100 800", variable: "--font-code-extended", display: "swap", preload: false, adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }],
});

// Text to read. Its letters are as wide as the other face's, so nothing moves when it arrives.
const words = localFont({
  src: [
    { path: "../fonts/ibm-plex-mono-latin-400.woff2", weight: "400", style: "normal" }, { path: "../fonts/ibm-plex-mono-latin-700.woff2", weight: "700", style: "normal" },
    { path: "../fonts/ibm-plex-mono-latin-400-italic.woff2", weight: "400", style: "italic" },
  ],
  variable: "--font-words", display: "swap", preload: false, adjustFontFallback: false,
});
const wordsExtended = localFont({
  src: [{ path: "../fonts/ibm-plex-mono-latin-ext-400.woff2", weight: "400", style: "normal" }],
  variable: "--font-words-extended", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF" }],
});

const description = "Deep dives by developers and researchers, one section at a time, with diagrams and code. Free to read, open to write.";

export function generateMetadata(): Metadata {
  return {
    metadataBase: process.env.BETTER_AUTH_URL ? new URL(process.env.BETTER_AUTH_URL) : undefined,
    title: { default: "SkillStudio: deep dives, one section at a time", template: "%s | SkillStudio" },
    description,
    openGraph: { siteName: "SkillStudio", type: "website", locale: "en" },
    twitter: { card: "summary_large_image" },
  };
}

export const viewport: Viewport = { themeColor: "#000000", colorScheme: "dark" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${code.variable} ${codeItalic.variable} ${codeExtended.variable} ${words.variable} ${wordsExtended.variable}`}>
      <body>
        <a className="skip-link" href="#main">Skip to content</a>
        <SiteFrame>{children}</SiteFrame>
      </body>
    </html>
  );
}
