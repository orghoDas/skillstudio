"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Search } from "lucide-react";
import { stored } from "./open-tabs";
import { mayLeave } from "./unsaved";

export type Place = { href: string; name: string; kind?: string; group?: string };
type Found = { articles: { slug: string; title: string; topic: string; section?: { slug: string; title: string } }[]; authors: { handle: string; name: string }[] };

const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform);
const noChange = () => () => {};

/** Jumps to any page, or searches articles, sections and authors. */
export function GoTo({ places }: { places: Place[] }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const mac = useSyncExternalStore(noChange, isMac, () => false);

  const [recent, setRecent] = useState<Place[]>([]);
  const [found, setFound] = useState<{ query: string; places: Place[] }>({ query: "", places: [] });

  const words = query.trim();
  // The search starts once typing pauses. Until it answers, the last results stay.
  useEffect(() => {
    if (words.length < 2) return;
    const stop = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/find?q=${encodeURIComponent(words)}`, { signal: stop.signal });
        if (!response.ok) return;
        const { articles, authors } = await response.json() as Found;
        setFound({ query: words, places: [
          ...articles.flatMap(({ slug, title, topic, section }) => [
            { href: `/articles/${slug}`, name: title, kind: topic, group: "Articles" },
            ...(section ? [{ href: `/articles/${slug}/${section.slug}`, name: section.title, kind: "Section", group: "Articles" }] : []),
          ]),
          ...authors.map(({ handle, name }) => ({ href: `/authors/${handle}`, name, group: "Authors" })),
        ] });
      } catch { /* Offline, or typing went on. The pages and the full search are still listed. */ }
    }, 180);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [words]);

  const matching = places.filter((place) => words.toLowerCase().split(/\s+/).every((word) => place.name.toLowerCase().includes(word)));
  const results: Place[] = words
    ? [...matching, ...(words.length > 1 ? found.places : []), { href: `/articles?q=${encodeURIComponent(words)}`, name: `Search every article for “${words}”`, group: "Search" }]
    : [...recent, ...places];
  const groups = [...Map.groupBy(results, (place) => place.group ?? "")];
  // The arrow keys follow the order on screen.
  const listed = groups.flatMap(([, items]) => items);
  const selected = Math.min(active, listed.length - 1);

  const open = () => {
    setQuery("");
    setActive(0);
    setIsOpen(true);
    setRecent(stored().filter((tab) => tab.href !== window.location.pathname).reverse().map((tab) => ({ href: tab.href, name: tab.title, group: "Recent" })));
    if (!dialog.current?.open) dialog.current?.showModal();
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (dialog.current?.open) dialog.current.close(); else open();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    document.getElementById(`place-${selected}`)?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  const go = async (place: Place | undefined) => {
    if (!place || !await mayLeave()) return;
    dialog.current?.close();
    router.push(place.href);
  };

  return (
    <>
      <button type="button" className="go-to-button" onClick={open} aria-haspopup="dialog"><Search size={16} aria-hidden /><span>Search or go to…</span><kbd aria-hidden>{mac ? "⌘K" : "Ctrl K"}</kbd></button>
      <dialog ref={dialog} className="go-to" aria-label="Search or go to a page" onClose={() => setIsOpen(false)} onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
        <div className="go-to-box">
          <input type="text" role="combobox" aria-label="Page or article" aria-expanded="true" aria-controls="places" aria-activedescendant={listed.length ? `place-${selected}` : undefined} aria-autocomplete="list"
            autoComplete="off" spellCheck={false} maxLength={100} placeholder="Search articles, authors and pages" value={query}
            onChange={(event) => { setQuery(event.target.value); setActive(0); }}
            onKeyDown={(event) => {
              const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
              if (step) {
                event.preventDefault();
                setActive((selected + step + listed.length) % listed.length);
              } else if (event.key === "Enter") {
                event.preventDefault();
                go(listed[selected]);
              }
            }} />
          <div id="places" className="places" role="listbox" aria-label="Pages and articles">
            {isOpen && groups.map(([group, items]) => (
              <div key={group} role="group" aria-label={group}>
                <p aria-hidden>{group}</p>
                {items.map((place) => {
                  const index = listed.indexOf(place);
                  return (
                    <div key={place.href} id={`place-${index}`} role="option" aria-selected={index === selected} className={place.kind === "Section" ? "place place--inside" : "place"} onMouseMove={() => setActive(index)} onClick={() => go(place)}>
                      <span>{place.name}</span>{place.kind && <small>{place.kind}</small>}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </dialog>
    </>
  );
}
