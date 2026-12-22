import Link from "next/link";
import { connection } from "next/server";
import { ChevronRight, FileText, Menu, X } from "lucide-react";
import { articleTree, type ArticleTree } from "@/articles/public";
import { currentUser } from "@/auth/session";
import { database } from "@/db/client";
import { staffPermissions } from "@/staff/permissions";
import { CurrentLink } from "./current-link";
import { GoTo, type Place } from "./go-to";
import { CloseOnFollow } from "./close-on-follow";
import { OpenTabs } from "./open-tabs";

/** The frame should still load if the database can't be read. */
async function optional<T>(name: string, work: Promise<T>): Promise<T | null> {
  return work.catch((error: unknown) => {
    console.error(`${name} failed:`, error instanceof Error ? error.message : "unknown error");
    return null;
  });
}

async function loadFrame() {
  await connection(); // Outside the catch above, which would hide Next.js’s own signal.
  const [user, tree] = await Promise.all([optional("Session lookup", currentUser()), optional("Article list", articleTree())]);
  const staff = user && await optional("Permission lookup", staffPermissions(database(), user.id));
  // Only the areas this person can open. Each page still checks access itself.
  const workspace: Place[] = user ? [
    { href: "/library", name: "Library" }, { href: "/write", name: "Write" },
    // The course side stays reachable until it's removed.
    { href: "/learn", name: "My learning" }, { href: "/saved", name: "Saved lessons" }, { href: "/certificates", name: "Certificates" },
    ...(user.role !== "student" ? [{ href: "/studio", name: "Studio" }] : []),
    ...(staff && staff.permissions.size > 0 ? [{ href: "/ops", name: "Operations" }] : []),
    { href: "/account", name: "Account" },
  ] : [];
  return { user, workspace, tree: tree ?? { total: 0, topics: [] } };
}

function Tree({ tree }: { tree: ArticleTree }) {
  return (
    <nav aria-label="Articles by topic" className="tree">
      <p className="tree-title" aria-hidden>Articles</p>
      {tree.topics.map((topic) => (
        <details key={topic.slug} open>
          <summary><ChevronRight size={14} aria-hidden /> {topic.name}</summary>
          <ul>{topic.articles.map((article) => (
            <li key={article.slug}><CurrentLink section href={`/articles/${article.slug}`}><FileText size={16} aria-hidden /><span>{article.title}</span></CurrentLink></li>
          ))}</ul>
        </details>
      ))}
      <CurrentLink href="/articles" className="tree-all">All {tree.total > 1 ? `${tree.total.toLocaleString("en-US")} ` : ""}articles</CurrentLink>
    </nav>
  );
}

export async function SiteFrame({ children }: { children: React.ReactNode }) {
  const { user, workspace, tree } = await loadFrame();
  const main: Place[] = [
    { href: "/articles", name: "Articles" }, { href: "/write", name: "Write" },
    user ? { href: "/library", name: "Library" } : { href: "/sign-in", name: "Sign in" },
  ];
  const places = [
    { href: "/", name: "Home" }, { href: "/articles", name: "All articles" }, ...tree.topics.map((topic) => ({ href: `/topics/${topic.slug}`, name: topic.name, kind: "Topic" })), ...(user ? workspace : [{ href: "/write", name: "Write" }]), { href: "/courses", name: "Course catalog" }, { href: "/verify", name: "Verify a certificate" },
    ...(user ? [] : [{ href: "/sign-in", name: "Sign in" }, { href: "/sign-up", name: "Create an account" }]),
    ...tree.topics.flatMap((topic) => topic.articles.map((article) => ({ href: `/articles/${article.slug}`, name: article.title, kind: topic.name }))),
  ];
  return (
    <>
      <header className="site-header">
        <Link href="/" className="brand" aria-label="SkillStudio home">SkillStudio<span className="cursor" aria-hidden /></Link>
        <GoTo places={places} />
        <nav aria-label="Main navigation" className="main-nav">
          {main.map((place) => <CurrentLink key={place.href} href={place.href} section={place.href !== "/sign-in"}>{place.name}</CurrentLink>)}
        </nav>
        <button type="button" className="secondary-button menu-button" popoverTarget="explorer"><Menu size={18} aria-hidden /> Menu</button>
      </header>
      <CloseOnFollow id="explorer" className="explorer sheet" label="Explorer">
        <div className="sheet-heading"><h2>Menu</h2><button type="button" className="icon-button" popoverTarget="explorer" popoverTargetAction="hide" aria-label="Close menu"><X size={18} aria-hidden /></button></div>
        <nav aria-label="Main menu" className="tree menu-links"><ul>{main.filter((place) => !workspace.some(({ href }) => href === place.href)).map((place) => <li key={place.href}><CurrentLink href={place.href}>{place.name}</CurrentLink></li>)}</ul></nav>
        {workspace.length > 0 && (
          <nav aria-label="Your workspace" className="tree">
            <p className="tree-title" aria-hidden>Workspace</p>
            <ul>{workspace.map((place) => <li key={place.href}><CurrentLink section href={place.href} prefetch={place.href === "/ops" ? false : undefined}>{place.name}</CurrentLink></li>)}</ul>
          </nav>
        )}
        <Tree tree={tree} />
      </CloseOnFollow>
      <OpenTabs />
      <main id="main" tabIndex={-1}>{children}</main>
      <footer className="status-bar">
        <span>Free</span>
        <span>Open to write</span>
        <a href="/feed.xml">RSS feed</a>
      </footer>
    </>
  );
}
