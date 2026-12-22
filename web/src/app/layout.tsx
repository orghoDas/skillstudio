import type { Metadata } from "next";
import Link from "next/link";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { ArrowUpRight, Terminal } from "lucide-react";
import { SiteNav } from "@/components/site-nav";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "SkillStudio — Course catalog", template: "%s | SkillStudio" },
  description: "Explore free courses in development, design, data, and infrastructure.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>
        <a className="skip-link" href="#main">Skip to content</a>
        <header className="site-header">
          <div className="shell header-inner">
            <Link href="/" className="brand" aria-label="SkillStudio home">
              <span className="brand-mark"><Terminal size={18} aria-hidden /></span>
              <span className="brand-name">SkillStudio</span>
            </Link>
            <SiteNav />
          </div>
        </header>
        <main id="main" tabIndex={-1}>{children}</main>
        <footer className="site-footer">
          <div className="shell footer-inner">
            <Link href="/" className="brand">SkillStudio</Link>
            <Link href="/verify" className="nav-link">Verify a certificate</Link>
            <Link href="/courses" className="nav-link">Course catalog <ArrowUpRight size={15} aria-hidden /></Link>
          </div>
        </footer>
      </body>
    </html>
  );
}
