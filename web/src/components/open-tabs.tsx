"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useUnsaved } from "./unsaved";

type Tab = { href: string; title: string };

export const tabsKey = "skillstudio-tabs";
const limit = 5;

export function stored(): Tab[] {
  try {
    const tabs: unknown = JSON.parse(sessionStorage.getItem(tabsKey) ?? "[]");
    return Array.isArray(tabs) ? tabs.filter((tab) => typeof tab?.href === "string" && tab.href.startsWith("/articles/") && typeof tab.title === "string") : [];
  } catch {
    return [];
  }
}

function store(tabs: Tab[]) {
  try {
    sessionStorage.setItem(tabsKey, JSON.stringify(tabs));
  } catch { /* Storage can be turned off. The tabs then last until the next full load. */ }
}

/** An article has one tab, which goes back to the section that was open. */
const sameTab = (one: string, other: string) => one === other || one.startsWith("/articles/") && one.split("/")[2] === other.split("/")[2] && other.startsWith("/articles/");

/**
 * The articles opened in this browser tab, like files in an editor.
 * Any other page shows as a tab only while it's open, so private pages leave no trace.
 */
export function OpenTabs() {
  const path = usePathname();
  const unsaved = useUnsaved();
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [title, setTitle] = useState("");

  useEffect(() => {
    const update = () => {
      // During navigation the next page's title can land while this tab is still open.
      if (window.location.pathname !== path) return;
      const name = path === "/" ? "Home" : document.title.replace(/ \| SkillStudio$/, "");
      setTitle(name);
      const open = stored();
      if (path.startsWith("/articles/") && !document.querySelector("main .message-page")) {
        const tab = { href: path, title: document.querySelector<HTMLElement>("[data-tab]")?.dataset.tab ?? name };
        const known = open.findIndex((other) => sameTab(other.href, path));
        if (known >= 0) open[known] = tab; else open.push(tab);
      }
      const kept = open.slice(-limit);
      store(kept);
      setTabs(kept);
    };
    update();
    // The page title can arrive just after the page itself.
    const observer = new MutationObserver(update);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [path]);

  const close = (href: string) => {
    const kept = tabs.filter((tab) => tab.href !== href);
    store(kept);
    setTabs(kept);
  };
  const listed = tabs.some((tab) => sameTab(tab.href, path)) ? tabs : [...tabs, { href: path, title }];
  return (
    <nav className="tabs" aria-label="Open pages">
      <ul>{listed.map((tab) => {
        const current = sameTab(tab.href, path);
        return (
          <li key={tab.href} className={current ? "tab tab--active" : "tab"}>
            <Link href={tab.href} aria-current={current ? "page" : undefined}>
              {current && unsaved && <span className="tab-unsaved"><span className="visually-hidden">Unsaved changes: </span></span>}
              <span className="tab-title">{tab.title}</span>
            </Link>
            {!current && <button type="button" onClick={() => close(tab.href)} aria-label={`Close ${tab.title}`}><X size={14} aria-hidden /></button>}
          </li>
        );
      })}</ul>
    </nav>
  );
}
