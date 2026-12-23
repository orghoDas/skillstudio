"use client";

import { ask } from "./confirm";
import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";

// Forms with typed text that hasn't been saved. Shared, so any link or button on the page can ask first.
const unsaved = new Set<HTMLFormElement>();
const listeners = new Set<() => void>();
// Forms that can save themselves. Each returns whether everything typed is now stored.
const autosaves = new Map<HTMLFormElement, () => Promise<boolean>>();
// Forms whose text is also kept in this browser. Leaving the page loses nothing, but sending another form there might.
const kept = new Set<HTMLFormElement>();
const draftPrefix = "skillstudio-draft:";
const question = "You have unsaved changes. If you go on, they’re lost.";

function mark(form: HTMLFormElement, dirty: boolean) {
  if (dirty === unsaved.has(form)) return;
  if (dirty) unsaved.add(form); else unsaved.delete(form);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Whether anything on the page is waiting to be saved. */
export const useUnsaved = () => useSyncExternalStore(subscribe, () => unsaved.size > 0, () => false);

/** False when another form has unsaved changes and the person chose to stay. Forms that save themselves do so first. */
export async function mayLeave(submitting?: HTMLFormElement) {
  for (const form of [...unsaved]) if (form !== submitting && await autosaves.get(form)?.()) mark(form, false);
  const others = waiting(submitting);
  if (others.length && !await ask(question, "Continue without saving")) return false;
  others.forEach((form) => mark(form, false));
  return true;
}

const waiting = (submitting?: HTMLFormElement) => [...unsaved].filter((form) => form !== submitting && (submitting || !kept.has(form)));

/** Back and Forward need the answer at once, which only the browser's own box can give. */
function confirmBack() {
  const others = waiting();
  if (!others.length) return true;
  if (!window.confirm(question)) return false;
  others.forEach((form) => mark(form, false));
  return true;
}

/** Everything in a form as one string, to compare later. */
export const contents = (form: HTMLFormElement) => JSON.stringify([...new FormData(form)].map(([name, value]) => [name, String(value)]));

function onClick(event: MouseEvent) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = (event.target as Element | null)?.closest?.<HTMLAnchorElement>("a[href]");
  if (!link || link.getAttribute("target") === "_blank" || link.hasAttribute("download") || link.getAttribute("href")!.startsWith("#")) return;
  if (!waiting().length) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  // Nothing is unsaved by the second click, so it goes through.
  void mayLeave().then((leave) => { if (leave) link.click(); });
}

function onUnload(event: BeforeUnloadEvent) {
  if (waiting().length) event.preventDefault();
}

/** Browsers that support it also ask before Back and Forward. */
function onNavigate(event: Event) {
  const { navigationType, cancelable } = event as Event & { navigationType?: string };
  if (navigationType === "traverse" && cancelable && !confirmBack()) event.preventDefault();
}

subscribeToPage();
function subscribeToPage() {
  if (typeof window === "undefined") return;
  // Capture, so this runs before the router handles the click.
  document.addEventListener("click", onClick, true);
  window.addEventListener("beforeunload", onUnload);
  (window as Window & { navigation?: EventTarget }).navigation?.addEventListener("navigate", onNavigate);
}

/** For a form that saves itself: says whether it has anything unsaved, and how to save it now. */
export function useAutosave(ref: RefObject<HTMLFormElement | null>, dirty: boolean, save: () => Promise<boolean>) {
  useEffect(() => {
    const form = ref.current;
    if (!form) return;
    mark(form, dirty);
    autosaves.set(form, save);
    return () => {
      mark(form, false);
      autosaves.delete(form);
    };
  }, [ref, dirty, save]);
}

/** Watches a form for unsaved changes. Pass a new `saved` value whenever its contents have been stored. */
export function useUnsavedForm(ref: RefObject<HTMLFormElement | null>, enabled: boolean, saved: unknown) {
  const [dirty, setDirty] = useState(false);
  const baseline = useRef<string>(undefined);
  const sent = useRef<string>(undefined);
  useEffect(() => {
    const form = ref.current;
    if (!enabled || !form) return;
    // What was sent counts as saved, not what has been typed since.
    if (saved || baseline.current === undefined) baseline.current = sent.current ?? contents(form);
    const check = () => {
      if (!form.isConnected) return;
      const changed = contents(form) !== baseline.current;
      mark(form, changed);
      setDirty(changed);
    };
    check();
    // Waits for React to read the new text first. Rendering sooner would put a controlled field's old text back.
    const typed = () => setTimeout(check);
    form.addEventListener("input", typed);
    const submit = () => { sent.current = contents(form); };
    form.addEventListener("submit", submit, true);
    // Runs after the browser has put the old values back.
    const reset = () => setTimeout(() => {
      baseline.current = contents(form);
      check();
    });
    form.addEventListener("reset", reset);
    return () => {
      form.removeEventListener("input", typed);
      form.removeEventListener("submit", submit, true);
      form.removeEventListener("reset", reset);
      mark(form, false);
    };
  }, [ref, enabled, saved]);
  return dirty;
}

/** Keeps a form's text area in this browser, so closing the tab doesn't lose it. Returns whether that's working. */
export function useDraft(ref: RefObject<HTMLFormElement | null>, key?: string) {
  const [works, setWorks] = useState(false);
  useEffect(() => {
    const form = ref.current;
    const area = form?.querySelector("textarea");
    if (!key || !form || !area) return;
    const keep = () => {
      try {
        if (area.value) localStorage.setItem(draftPrefix + key, area.value); else localStorage.removeItem(draftPrefix + key);
        kept.add(form);
      } catch {
        kept.delete(form); // Storage is off or full, so leaving asks first.
      }
      setWorks(kept.has(form));
    };
    area.addEventListener("input", keep);
    try {
      const text = localStorage.getItem(draftPrefix + key);
      if (text && !area.value) {
        area.value = text;
        area.dispatchEvent(new Event("input", { bubbles: true }));
      }
    } catch { /* Storage is off. */ }
    return () => {
      area.removeEventListener("input", keep);
      kept.delete(form);
    };
  }, [ref, key]);
  return works;
}

/** Deletes kept drafts whose key starts with `start`, except the ones listed. */
export function forgetDrafts(start = "", except: string[] = []) {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(draftPrefix + start) && !except.includes(key.slice(draftPrefix.length))) localStorage.removeItem(key);
    }
  } catch { /* Nothing was stored. */ }
}

/** Saves with Ctrl+S or Command+S from inside the form. */
export function saveKey(event: React.KeyboardEvent<HTMLFormElement>) {
  if (event.key.toLowerCase() !== "s" || !(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey) return;
  event.preventDefault();
  event.currentTarget.requestSubmit();
}
