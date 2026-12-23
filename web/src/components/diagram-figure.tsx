"use client";

import { useRef, useState } from "react";
import { ChevronRight, Maximize2, Minus, Plus, X } from "lucide-react";
import { useOverflow } from "./use-overflow";

const zooms = [.5, .75, 1, 1.5, 2, 3];

/** A diagram at its own size, with a full-window view that can fit it to the screen or enlarge it. */
export function DiagramFigure({ src, width, height, alt, title, text }: { src: string; width: number; height: number; alt?: string; title?: string; text: string }) {
  const frame = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const { wide, more } = useOverflow(frame);
  const [isOpen, setIsOpen] = useState(false);
  /** An index into the zoom levels, or nothing while it fits the window. */
  const [zoom, setZoom] = useState<number>();
  const name = title ?? alt ?? "Diagram";
  const image = { src, alt: alt ?? name };

  const step = (by: 1 | -1) => {
    const shown = dialog.current!.querySelector("img")!.getBoundingClientRect().width / width;
    const next = by > 0 ? zooms.findIndex((level) => level > shown + .01) : zooms.findLastIndex((level) => level < shown - .01);
    if (next >= 0) setZoom(next);
  };

  return (
    <figure className="diagram">
      <div className="diagram-box" data-more={more || undefined}>
        <div ref={frame} className="diagram-frame" role="region" aria-label={name} tabIndex={0}>
          {/* eslint-disable-next-line @next/next/no-img-element -- an SVG at its own size needs no optimizing. */}
          <img {...image} alt={image.alt} width={width} height={height} loading="lazy" decoding="async" />
        </div>
      </div>
      {title && <figcaption>{title}</figcaption>}
      <div className="diagram-tools">
        <button type="button" aria-haspopup="dialog" onClick={() => { setZoom(undefined); setIsOpen(true); dialog.current?.showModal(); }}><Maximize2 size={15} aria-hidden /> Open full size</button>
        {wide && <span>Scrolls sideways</span>}
        <details><summary><ChevronRight size={15} aria-hidden /> View as text</summary><pre className="diagram-text" tabIndex={0}>{text}</pre></details>
      </div>
      <dialog ref={dialog} className="diagram-view" aria-label={name} onClose={() => setIsOpen(false)}>
        <div className="diagram-view-bar">
          <strong>{name}</strong>
          <button type="button" aria-pressed={zoom === undefined} onClick={() => setZoom(undefined)}>Fit</button>
          <button type="button" className="icon-button" aria-label="Zoom out" onClick={() => step(-1)}><Minus size={18} aria-hidden /></button>
          <button type="button" className="icon-button" aria-label="Zoom in" onClick={() => step(1)}><Plus size={18} aria-hidden /></button>
          <button type="button" className="icon-button" aria-label="Close diagram" onClick={() => dialog.current?.close()}><X size={18} aria-hidden /></button>
        </div>
        <div className="diagram-canvas" data-fit={zoom === undefined || undefined} role="region" aria-label="Diagram" tabIndex={0}>
          {/* eslint-disable-next-line @next/next/no-img-element -- as above. */}
          {isOpen && <img {...image} alt={image.alt} width={Math.round(width * (zooms[zoom ?? -1] ?? 1))} height={Math.round(height * (zooms[zoom ?? -1] ?? 1))} />}
        </div>
      </dialog>
    </figure>
  );
}
