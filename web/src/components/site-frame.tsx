import Link from "next/link";
import { connection } from "next/server";
import { ChevronRight, Menu, X } from "lucide-react";
import { currentUser } from "@/auth/session";
import { courseTree, type CourseTree } from "@/catalog/public-catalog";
import { database } from "@/db/client";
import { staffPermissions } from "@/staff/permissions";
import { CourseIcon } from "./course-card";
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
  const [user, tree] = await Promise.all([optional("Session lookup", currentUser()), optional("Course list", courseTree())]);
  const staff = user && await optional("Permission lookup", staffPermissions(database(), user.id));
  // Only the areas this person can open. Each page still checks access itself.
  const workspace: Place[] = user ? [
    { href: "/learn", name: "My learning" }, { href: "/saved", name: "Saved" }, { href: "/certificates", name: "Certificates" },
    ...(user.role !== "student" ? [{ href: "/studio", name: "Studio" }] : []),
    ...(staff && staff.permissions.size > 0 ? [{ href: "/ops", name: "Operations" }] : []),
    { href: "/write", name: "Write" }, { href: "/account", name: "Account" },
  ] : [];
  return { user, workspace, tree: tree ?? { total: 0, topics: [] } };
}

function Tree({ tree }: { tree: CourseTree }) {
  return (
    <nav aria-label="Courses by topic" className="tree">
      <p className="tree-title" aria-hidden>Courses</p>
      {tree.topics.map((topic) => (
        <details key={topic.name} open>
          <summary><ChevronRight size={14} aria-hidden /> {topic.name}</summary>
          <ul>{topic.courses.map((course) => (
            <li key={course.slug}><CurrentLink section href={`/courses/${course.slug}`}><CourseIcon artwork={course.artwork} /><span>{course.title}</span></CurrentLink></li>
          ))}</ul>
        </details>
      ))}
      <CurrentLink href="/courses" className="tree-all">All {tree.total > 0 ? `${tree.total} ` : ""}courses</CurrentLink>
    </nav>
  );
}

export async function SiteFrame({ children }: { children: React.ReactNode }) {
  const { user, workspace, tree } = await loadFrame();
  const main: Place[] = [
    { href: "/courses", name: "Courses" }, { href: "/verify", name: "Verify" },
    ...(user ? [{ href: "/learn", name: "My learning" }] : [{ href: "/sign-in", name: "Sign in" }]),
  ];
  const places = [
    { href: "/", name: "Home" }, { href: "/courses", name: "Course catalog" }, ...workspace, { href: "/verify", name: "Verify a certificate" },
    ...(user ? [] : [{ href: "/sign-in", name: "Sign in" }, { href: "/sign-up", name: "Create an account" }]),
    ...tree.topics.flatMap((topic) => topic.courses.map((course) => ({ href: `/courses/${course.slug}`, name: course.title, kind: topic.name }))),
  ];
  return (
    <>
      <header className="site-header">
        <Link href="/" className="brand" aria-label="SkillStudio home">SkillStudio<span className="cursor" aria-hidden /></Link>
        <GoTo places={places} />
        <nav aria-label="Main navigation" className="main-nav">
          {main.map((place) => <CurrentLink key={place.href} href={place.href} section={place.href === "/courses"}>{place.name}</CurrentLink>)}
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
        <span>Every course reviewed</span>
        <Link href="/verify">Verify a certificate</Link>
      </footer>
    </>
  );
}
