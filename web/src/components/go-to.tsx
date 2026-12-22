"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Search } from "lucide-react";
import { mayLeave } from "./unsaved";

export type Place = { href: string; name: string; kind?: string };

const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform);
const noChange = () => () => {};

/** Jumps to any page or article by typing part of its name. */
export function GoTo({ places }: { places: Place[] }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const mac = useSyncExternalStore(noChange, isMac, () => false);

  const text = query.trim().toLowerCase();
  const found = places.filter((place) => text.split(/\s+/).every((word) => `${place.name} ${place.kind ?? ""}`.toLowerCase().includes(word)));
  const results: Place[] = text ? [...found, { href: `/articles?q=${encodeURIComponent(query.trim())}`, name: `Search every article for “${query.trim()}”` }] : found;
  const selected = Math.min(active, results.length - 1);

  const open = () => {
    setQuery("");
    setActive(0);
    setIsOpen(true);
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
      <button type="button" className="go-to-button" onClick={open} aria-haspopup="dialog"><Search size={16} aria-hidden /><span>Go to…</span><kbd aria-hidden>{mac ? "⌘K" : "Ctrl K"}</kbd></button>
      <dialog ref={dialog} className="go-to" aria-label="Go to a page or article" onClose={() => setIsOpen(false)} onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
        <div className="go-to-box">
          <input type="text" role="combobox" aria-label="Page or article" aria-expanded="true" aria-controls="places" aria-activedescendant={results.length ? `place-${selected}` : undefined} aria-autocomplete="list"
            autoComplete="off" spellCheck={false} maxLength={100} placeholder="Type a page or article" value={query}
            onChange={(event) => { setQuery(event.target.value); setActive(0); }}
            onKeyDown={(event) => {
              const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
              if (step) {
                event.preventDefault();
                setActive((selected + step + results.length) % results.length);
              } else if (event.key === "Enter") {
                event.preventDefault();
                go(results[selected]);
              }
            }} />
          <ul id="places" role="listbox" aria-label="Pages and articles">
            {isOpen && results.map((place, index) => (
              <li key={`${place.href}${place.name}`} id={`place-${index}`} role="option" aria-selected={index === selected} onMouseMove={() => setActive(index)} onClick={() => go(place)}>
                <span>{place.name}</span>{place.kind && <small>{place.kind}</small>}
              </li>
            ))}
          </ul>
        </div>
      </dialog>
    </>
  );
}
