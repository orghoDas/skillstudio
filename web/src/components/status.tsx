"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { readingMinutes } from "@/articles/text";

const never = () => () => {};

/** Shows what's happening on this page in the bar at the bottom of the window. */
export function Status({ children }: { children: React.ReactNode }) {
  const bar = useSyncExternalStore(never, () => document.getElementById("status"), () => null);
  return bar && createPortal(children, bar);
}

/** Where a reader is in the article, and about how long the rest takes. */
export function ReadingStatus({ place, words, after }: { place?: string; /** Words in this text. */ words: number; /** Words in the sections that follow. */ after: number }) {
  const [left, setLeft] = useState(words);
  useEffect(() => {
    const update = () => {
      const text = document.querySelector("main .article-body");
      if (!text) return;
      const { top, height } = text.getBoundingClientRect();
      const unread = Math.min(1, Math.max(0, (top + height - window.innerHeight) / height));
      // Steps of 20 words are fine enough for minutes, and spare most renders.
      setLeft(Math.ceil(words * unread / 20) * 20);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => { window.removeEventListener("scroll", update); window.removeEventListener("resize", update); };
  }, [words]);
  const total = left + after;
  return <Status>{place && <span>{place}</span>}<span>{total ? `About ${readingMinutes(total)} min left` : "You’re at the end"}</span></Status>;
}
