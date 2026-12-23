import Link from "next/link";
import { connection } from "next/server";
import { ChevronRight, FileText, Menu, X } from "lucide-react";
import { articleTree, type ArticleTree } from "@/articles/public";
import { currentUser } from "@/auth/session";
import { database } from "@/db/client";
import { staffPermissions } from "@/staff/permissions";
import { ConfirmDialog } from "./confirm";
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
  return { user, isStaff: Boolean(staff && staff.permissions.size > 0), tree: tree ?? { total: 0, topics: [] } };
}

function Tree({ tree }: { tree: ArticleTree }) {
  return (
    <nav aria-label="Articles by topic" className="tree">
      <p className="tree-title" aria-hidden>Articles</p>
      {tree.topics.map((topic) => (
        <div key={topic.slug} className="tree-topic">
          <CurrentLink href={`/topics/${topic.slug}`}>{topic.name}</CurrentLink>
          <details open>
          <summary><ChevronRight size={14} aria-hidden /><span className="visually-hidden">Articles about {topic.name}</span></summary>
          <ul>{topic.articles.map((article) => (
            <li key={article.slug}><CurrentLink section href={`/articles/${article.slug}`}><FileText size={16} aria-hidden /><span>{article.title}</span></CurrentLink></li>
          ))}</ul>
          </details>
        </div>
      ))}
      <CurrentLink href="/articles" className="tree-all">All {tree.total > 1 ? `${tree.total.toLocaleString("en-US")} ` : ""}articles</CurrentLink>
    </nav>
  );
}

export async function SiteFrame({ children }: { children: React.ReactNode }) {
  const { user, isStaff, tree } = await loadFrame();
  // Only the areas this person can open. Each page still checks access itself.
  const main: Place[] = [
    { href: "/articles", name: "Articles" }, { href: "/write", name: "Write" },
    ...(user ? [{ href: "/library", name: "Library" }, ...(isStaff ? [{ href: "/ops", name: "Operations" }] : []), { href: "/account", name: "Account" }] : [{ href: "/sign-in", name: "Sign in" }]),
  ];
  const places: Place[] = [
    ...(user ? [{ href: "/write/new", name: "New article", group: "Pages" }] : []),
    { href: "/", name: "Home", group: "Pages" }, ...main.map((place) => ({ ...place, group: "Pages" })), ...(user ? [] : [{ href: "/sign-up", name: "Create an account", group: "Pages" }]),
    { href: "/rules", name: "Content rules", group: "Pages" },
    ...tree.topics.map((topic) => ({ href: `/topics/${topic.slug}`, name: topic.name, group: "Topics" })),
  ];
  return (
    <>
      <header className="site-header">
        <Link href="/" className="brand" aria-label="SkillStudio home">SkillStudio<span className="cursor" aria-hidden /></Link>
        <GoTo places={places} />
        <nav aria-label="Main navigation" className="main-nav">
          {main.map((place) => <CurrentLink key={place.href} href={place.href} section={place.href !== "/sign-in"} prefetch={place.href === "/ops" ? false : undefined}>{place.name}</CurrentLink>)}
        </nav>
        <button type="button" className="secondary-button menu-button" popoverTarget="explorer"><Menu size={18} aria-hidden /> Menu</button>
      </header>
      <CloseOnFollow id="explorer" className="explorer sheet" label="Explorer">
        <div className="sheet-heading"><h2>Menu</h2><button type="button" className="icon-button" popoverTarget="explorer" popoverTargetAction="hide" aria-label="Close menu"><X size={18} aria-hidden /></button></div>
        <nav aria-label="Main menu" className="tree menu-links"><ul>{main.map((place) => <li key={place.href}><CurrentLink section={place.href !== "/sign-in"} href={place.href} prefetch={place.href === "/ops" ? false : undefined}>{place.name}</CurrentLink></li>)}</ul></nav>
        <Tree tree={tree} />
      </CloseOnFollow>
      <OpenTabs />
      <main id="main" tabIndex={-1}>{children}</main>
      <footer className="status-bar">
        <div id="status" className="status-live" />
        <span className="status-fact">Free</span>
        <span className="status-fact">Open to write</span>
        <nav aria-label="About SkillStudio"><Link href="/rules">Rules</Link><Link href="/terms">Terms</Link><Link href="/privacy">Privacy</Link><a href="/feed.xml">RSS feed</a></nav>
      </footer>
      <ConfirmDialog />
    </>
  );
}
