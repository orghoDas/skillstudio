"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Bold, CircleAlert, CircleHelp, Code, Heading2, ImagePlus, Italic, Link2, List, Sigma, Table, Workflow } from "lucide-react";
import { saveSectionAction } from "@/articles/actions";
import { countWords, maxSectionLength, newSection } from "@/articles/text";
import { diagramTemplates } from "@/content/templates";
import { FormMessage } from "./form";
import { Status } from "./status";
import { saveKey, useAutosave } from "./unsaved";

type Text = { title: string; body: string };
type Props = { articleId: string; sectionId: string; revision: number; initial: Text; problems: { message: string; line?: number }[]; startLine?: number; /** The saved text as readers see it, and the line each block of it starts on. */ preview: React.ReactNode; lines: number[]; /** Such as "Section 2 of 3". */ place: string };

const same = (a: Text, b: Text) => a.title === b.title && a.body === b.body;
const maxUpload = 4 * 1024 * 1024;
const commonDiagrams = 4;
const syntax = [
  ["## Heading", "A heading. Use ### for one below it."], ["**bold**, *italic*", "Emphasis"], ["`code`", "Code in a sentence"], ["- item", "A list. Start with 1. for a numbered one."],
  ["[text](https://…)", "A link"], ["> text", "A quote or a takeaway"], ["Fact.[^1]", "A footnote. Write [^1]: and its text on a line below."], ["$$x^2$$", "Math"],
  ["```ts title=\"cache.ts\" {3-5}", "Code with a title, and lines 3 to 5 marked. End it with ```."],
] as const;

/** Writes a section and saves it as it's typed. The page shows the saved text beside it as a preview. */
export function SectionEditor({ articleId, sectionId, revision, initial, problems, startLine, preview, lines, place }: Props) {
  const [text, setText] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [caret, setCaret] = useState({ line: 1, column: 1 });
  const [open, setOpen] = useState<"diagrams" | "all diagrams" | "help">();
  const [view, setView] = useState<"write" | "preview">("write");
  const [upload, setUpload] = useState<{ busy?: boolean; error?: string }>({});
  const form = useRef<HTMLFormElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLElement>(null);
  // What the save loop reads, because typing goes on while a save is on its way.
  const live = useRef({ text: initial, saved: initial, revision, running: undefined as Promise<boolean> | undefined });
  const fieldId = useId();
  const dirty = !same(text, saved);

  /** Saves until nothing typed is left over. Only one save runs at a time. */
  const save = useCallback(() => live.current.running ??= (async () => {
    const now = live.current;
    await null; // Lets "running" be set first, so clearing it below always comes after.
    setSaving(true);
    try {
      while (!same(now.text, now.saved)) {
        const sent = now.text;
        if (!sent.title.trim()) {
          setError("Give the section a title so it can be saved.");
          return false;
        }
        const data = new FormData();
        for (const [name, value] of Object.entries({ articleId, sectionId, revision: String(now.revision), ...sent })) data.set(name, value);
        const result = await saveSectionAction(data).catch(() => null);
        if (!result?.revision) {
          setError(result?.error ?? "Couldn’t save. Your text is still here, and we’ll keep trying.");
          if (!result) setRetry((count) => count + 1);
          return false;
        }
        now.revision = result.revision;
        now.saved = sent;
        setSaved(sent);
        setRetry(0);
      }
      setError("");
      return true;
    } finally {
      now.running = undefined;
      setSaving(false);
    }
  })(), [articleId, sectionId]);
  useAutosave(form, dirty, save);

  useEffect(() => {
    if (same(text, live.current.saved)) return;
    const timer = setTimeout(save, retry ? 8000 : 1200);
    return () => clearTimeout(timer);
  }, [text, retry, save]);

  const change = (part: Partial<Text>) => {
    live.current.text = { ...live.current.text, ...part };
    setText(live.current.text);
  };

  const goToLine = useCallback((line: number) => {
    const field = area.current;
    if (!field) return;
    const lines = field.value.split("\n");
    const start = lines.slice(0, line - 1).reduce((sum, item) => sum + item.length + 1, 0);
    field.focus();
    field.setSelectionRange(start, start + (lines[line - 1]?.length ?? 0));
    // Browsers don't scroll to a selection by themselves. Wrapped lines make this approximate.
    field.scrollTop = Math.max(0, ((line - 1) / lines.length) * field.scrollHeight - field.clientHeight / 3);
  }, []);
  useEffect(() => { if (startLine) goToLine(startLine); }, [startLine, goToLine]);
  useEffect(() => { if (initial.title === newSection) form.current?.querySelector("input")?.select(); }, [initial.title]);

  // Keeps the preview on the part being written.
  useEffect(() => {
    const box = panel.current;
    const block = box?.querySelector(".article-body")?.children[lines.findLastIndex((line) => line <= caret.line)];
    if (!box || !block) return;
    const top = block.getBoundingClientRect().top - box.getBoundingClientRect().top;
    if (top < 0 || top > box.clientHeight / 2) box.scrollTop += top - box.clientHeight / 5;
  }, [caret.line, lines, view]);

  /** Puts text at the caret in a way that Undo can take back. `select` is what to highlight in it, and "" puts the caret at `at`. */
  const insert = (value: string, select: string, at = value.indexOf(select)) => {
    const field = area.current!;
    field.focus();
    const start = field.selectionStart;
    if (!document.execCommand("insertText", false, value)) {
      field.setRangeText(value);
      change({ body: field.value });
    }
    field.setSelectionRange(start + at, start + at + select.length);
  };
  const insertBlock = (value: string, select: string, at = value.indexOf(select)) => {
    const { value: all, selectionStart, selectionEnd } = area.current!;
    const [before, after] = [all.slice(0, selectionStart), all.slice(selectionEnd)];
    const lead = !before || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
    insert(lead + value + (after.startsWith("\n\n") ? "" : after.startsWith("\n") ? "\n" : "\n\n"), select, lead.length + at);
  };

  /** Puts marks around what's selected, or around a word to replace. */
  const wrap = (before: string, after: string, word: string) => {
    const field = area.current!;
    const chosen = field.value.slice(field.selectionStart, field.selectionEnd) || word;
    insert(before + chosen + after, chosen, before.length);
  };
  /** Starts the selected lines with a mark, or takes it off again. */
  const mark = (prefix: string) => {
    const field = area.current!;
    const { value, selectionStart, selectionEnd } = field;
    const from = selectionStart ? value.lastIndexOf("\n", selectionStart - 1) + 1 : 0;
    const end = value.indexOf("\n", selectionEnd);
    const rows = value.slice(from, end < 0 ? value.length : end).split("\n");
    const marked = rows.every((row) => row.startsWith(prefix));
    field.setSelectionRange(from, end < 0 ? value.length : end);
    const next = rows.map((row) => marked ? row.slice(prefix.length) : prefix + row).join("\n");
    insert(next, "", next.length);
  };

  const addImage = async (file: File) => {
    if (upload.busy) return;
    if (file.size > maxUpload) return setUpload({ error: "Images can be up to 4 MB." });
    setUpload({ busy: true });
    try {
      const response = await fetch(`/api/articles/${articleId}/images`, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: file });
      const result: { id?: string; error?: string } = await response.json();
      if (!result.id) return setUpload({ error: result.error ?? "The image couldn’t be uploaded. Try again." });
      setUpload({});
      insertBlock(`![](/images/${result.id})`, "", 2);
    } catch {
      setUpload({ error: "The image couldn’t be uploaded. Check your connection and try again." });
    }
  };

  const code = () => {
    const field = area.current!;
    const chosen = field.value.slice(field.selectionStart, field.selectionEnd);
    insertBlock(`\`\`\`ts title="example.ts"\n${chosen || "const answer = 42;"}\n\`\`\``, chosen || "const answer = 42;");
  };

  const placeCaret = (field: HTMLTextAreaElement) => {
    const before = field.value.slice(0, field.selectionStart).split("\n");
    setCaret({ line: before.length, column: before.at(-1)!.length + 1 });
  };
  const shortcuts = (event: React.KeyboardEvent<HTMLFormElement>) => {
    saveKey(event);
    if (event.target !== area.current || !(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key !== "b" && key !== "i") return;
    event.preventDefault();
    if (key === "b") wrap("**", "**", "bold"); else wrap("*", "*", "italic");
  };
  const toggle = (name: "diagrams" | "help") => setOpen(open?.endsWith(name) ? undefined : name);
  // An empty section has nothing to fix yet.
  const toFix = text.body.trim() ? problems : [];

  const status = (
    <>
      <span>Line {caret.line}, column {caret.column}</span>
      <span>{countWords(text.body).toLocaleString("en-US")} words</span>
      {toFix.length > 0 && <span>{toFix.length} to fix</span>}
      <span className={error && dirty ? "writing-failed" : dirty ? "unsaved" : undefined}>{saving ? "Saving…" : error && dirty ? <><CircleAlert size={15} aria-hidden /> Not saved</> : dirty ? "Unsaved changes" : "Saved"}</span>
    </>
  );

  return (
    <form ref={form} className="section-editor" data-view={view} aria-label="Section" onKeyDown={shortcuts} onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <div className="view-switch" role="group" aria-label="View">
        <button type="button" aria-pressed={view === "write"} onClick={() => setView("write")}>Write</button>
        <button type="button" aria-pressed={view === "preview"} onClick={() => setView("preview")}>Preview</button>
      </div>
      <div className="writing-box">
        <label className="visually-hidden" htmlFor={`${fieldId}-title`}>Title</label>
        <input className="writing-title" id={`${fieldId}-title`} name="title" maxLength={140} required placeholder="Section title" value={text.title} onChange={(event) => change({ title: event.target.value })} />
        <div className="writing-tools" role="toolbar" aria-label="Format and insert">
          <button type="button" title="Heading" aria-label="Heading" onClick={() => mark("## ")}><Heading2 size={17} aria-hidden /></button>
          <button type="button" title="Bold (Ctrl or Command B)" aria-label="Bold" onClick={() => wrap("**", "**", "bold")}><Bold size={17} aria-hidden /></button>
          <button type="button" title="Italic (Ctrl or Command I)" aria-label="Italic" onClick={() => wrap("*", "*", "italic")}><Italic size={17} aria-hidden /></button>
          <button type="button" title="List" aria-label="List" onClick={() => mark("- ")}><List size={17} aria-hidden /></button>
          <button type="button" title="Link" aria-label="Link" onClick={() => {
            const chosen = area.current!.value.slice(area.current!.selectionStart, area.current!.selectionEnd) || "link text";
            insert(`[${chosen}](https://)`, "", chosen.length + 11);
          }}><Link2 size={17} aria-hidden /></button>
          <button type="button" title="Table" aria-label="Table" onClick={() => insertBlock("| Name | Value |\n| --- | --- |\n| One | 1 |", "Name")}><Table size={17} aria-hidden /></button>
          <button type="button" onClick={code}><Code size={16} aria-hidden /> Code</button>
          <button type="button" aria-expanded={open?.endsWith("diagrams") ?? false} aria-controls={`${fieldId}-diagrams`} onClick={() => toggle("diagrams")}><Workflow size={16} aria-hidden /> Diagram</button>
          <button type="button" aria-disabled={upload.busy} onClick={() => { if (!upload.busy) picker.current?.click(); }}><ImagePlus size={16} aria-hidden /> {upload.busy ? "Uploading…" : "Image"}</button>
          <button type="button" onClick={() => insertBlock("$$\nx = \\frac{a}{b}\n$$", "x = \\frac{a}{b}")}><Sigma size={16} aria-hidden /> Math</button>
          <button type="button" aria-expanded={open === "help"} aria-controls={`${fieldId}-help`} onClick={() => toggle("help")}><CircleHelp size={16} aria-hidden /> Help</button>
          <input ref={picker} type="file" accept="image/png,image/jpeg,image/webp" hidden aria-label="Image file" onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void addImage(file);
          }} />
        </div>
        <div id={`${fieldId}-diagrams`} className="writing-tools" role="group" aria-label="Kind of diagram" hidden={!open?.endsWith("diagrams")}>
          {diagramTemplates.slice(0, open === "all diagrams" ? undefined : commonDiagrams).map(([name, source]) => (
            <button key={name} type="button" onClick={() => { setOpen(undefined); insertBlock(`\`\`\`mermaid title="" alt=""\n${source}\n\`\`\``, "", '```mermaid title="" alt="'.length); }}>{name}</button>
          ))}
          {open !== "all diagrams" && <button type="button" onClick={() => setOpen("all diagrams")}>More kinds…</button>}
        </div>
        <div id={`${fieldId}-help`} className="writing-help" hidden={open !== "help"}>
          <dl>{syntax.map(([write, meaning]) => <div key={write}><dt><code>{write}</code></dt><dd>{meaning}</dd></div>)}</dl>
          <p>The Diagram button gives you a drawing that works. Change its words, or read <a className="inline-link" href="https://mermaid.js.org/intro/syntax-reference.html" target="_blank" rel="noopener noreferrer">how to write Mermaid diagrams</a>. You can paste or drop images into the text.</p>
        </div>
        <label className="visually-hidden" htmlFor={`${fieldId}-body`}>Text</label>
        <textarea ref={area} id={`${fieldId}-body`} name="body" maxLength={maxSectionLength} value={text.body} placeholder="Write in Markdown. Help shows how."
          onChange={(event) => { change({ body: event.target.value }); placeCaret(event.currentTarget); }}
          onSelect={(event) => placeCaret(event.currentTarget)}
          onPaste={(event) => {
            const file = [...event.clipboardData.files].find((item) => item.type.startsWith("image/"));
            // Copying from a document can bring a picture of the text along with the text.
            if (!file || event.clipboardData.types.includes("text/plain")) return;
            event.preventDefault();
            void addImage(file);
          }}
          onDrop={(event) => {
            const file = event.dataTransfer.files[0];
            if (!file) return;
            event.preventDefault();
            void addImage(file);
          }} />
        {toFix.length > 0 && (
          <section aria-label="Before you publish" className="writing-problems">
            <ul className="problems">{toFix.map(({ message, line }) => (
              <li key={`${line}${message}`}>{line ? <button type="button" className="text-button" onClick={() => goToLine(line)}>Line {line}</button> : null} {message}</li>
            ))}</ul>
          </section>
        )}
        <div className="writing-errors"><FormMessage error={upload.error} /><FormMessage error={error} /></div>
        {/* Wide windows show this in the bar at the bottom instead. */}
        <p className="writing-status">{status}</p>
        <Status><span>{place}</span>{status}</Status>
      </div>
      <section ref={panel} className="preview-panel" aria-labelledby={`${fieldId}-preview`} tabIndex={0}>
        <h2 id={`${fieldId}-preview`}>Preview</h2>
        {preview}
      </section>
    </form>
  );
}
