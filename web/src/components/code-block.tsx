"use client";

import { useRef, useState } from "react";
import { Check, Copy, WrapText } from "lucide-react";
import { useOverflow } from "./use-overflow";

const label = { idle: "Copy", done: "Copied", failed: "Select and copy" } as const;

export function CodeBlock({ language, title, numbered, children }: { language?: string; title?: string; numbered?: boolean; children: React.ReactNode }) {
  const block = useRef<HTMLPreElement>(null);
  const [state, setState] = useState<keyof typeof label>("idle");
  const { wide } = useOverflow(block);
  const [wrapped, setWrapped] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(block.current?.textContent.replace(/\n$/, "") ?? "");
      setState("done");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("idle"), 2000);
  };
  return (
    <div className="code-block">
      <div className="code-bar">
        <span>{title && <strong>{title}</strong>}{language ?? "text"}</span>
        {(wide || wrapped) && <button type="button" className="wrap-button" aria-pressed={wrapped} onClick={() => setWrapped(!wrapped)}><WrapText size={15} aria-hidden /> Wrap</button>}
        <button type="button" onClick={copy}>{state === "done" ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />} <span aria-live="polite">{label[state]}</span></button>
      </div>
      <pre ref={block} tabIndex={0} className={[numbered && "numbered", wrapped && "wrapped"].filter(Boolean).join(" ") || undefined}>{children}</pre>
    </div>
  );
}
