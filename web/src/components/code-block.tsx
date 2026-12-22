"use client";

import { useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

const label = { idle: "Copy", done: "Copied", failed: "Select and copy" } as const;

export function CodeBlock({ language, children }: { language?: string; children: React.ReactNode }) {
  const block = useRef<HTMLPreElement>(null);
  const [state, setState] = useState<keyof typeof label>("idle");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(block.current?.innerText.replace(/\n$/, "") ?? "");
      setState("done");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("idle"), 2000);
  };
  return (
    <div className="code-block">
      <div className="code-bar">
        <span>{language ?? "text"}</span>
        <button type="button" onClick={copy}>{state === "done" ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />} <span aria-live="polite">{label[state]}</span></button>
      </div>
      <pre ref={block} tabIndex={0}>{children}</pre>
    </div>
  );
}
