"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Code, ImagePlus, Sigma, Workflow } from "lucide-react";
import { saveSectionAction } from "@/articles/actions";
import { countWords, maxSectionLength } from "@/articles/text";
import { diagramTemplates } from "@/content/templates";
import { FormMessage } from "./form";
import { saveKey, useAutosave } from "./unsaved";

type Text = { title: string; body: string };
type Props = { articleId: string; sectionId: string; revision: number; initial: Text; problems: { message: string; line?: number }[]; startLine?: number };

const same = (a: Text, b: Text) => a.title === b.title && a.body === b.body;
const maxUpload = 4 * 1024 * 1024;

/** Writes a section and saves it as it's typed. The page shows the saved text beside it as a preview. */
export function SectionEditor({ articleId, sectionId, revision, initial, problems, startLine }: Props) {
  const [text, setText] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [caret, setCaret] = useState({ line: 1, column: 1 });
  const [choosing, setChoosing] = useState(false);
  const [upload, setUpload] = useState<{ busy?: boolean; error?: string }>({});
  const form = useRef<HTMLFormElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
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

  return (
    <form ref={form} className="section-editor" aria-label="Section" onKeyDown={saveKey} onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <div className="field">
        <label htmlFor={`${fieldId}-title`}>Title</label>
        <input id={`${fieldId}-title`} name="title" maxLength={140} required value={text.title} onChange={(event) => change({ title: event.target.value })} />
      </div>
      <div className="field">
        <label htmlFor={`${fieldId}-body`}>Text</label>
        <div className="writing-box">
          <div className="writing-tools" role="group" aria-label="Insert">
            <button type="button" onClick={code}><Code size={16} aria-hidden /> Code</button>
            <button type="button" aria-expanded={choosing} aria-controls={`${fieldId}-diagrams`} onClick={() => setChoosing(!choosing)}><Workflow size={16} aria-hidden /> Diagram</button>
            <button type="button" aria-disabled={upload.busy} onClick={() => { if (!upload.busy) picker.current?.click(); }}><ImagePlus size={16} aria-hidden /> {upload.busy ? "Uploading…" : "Image"}</button>
            <button type="button" onClick={() => insertBlock("$$\nx = \\frac{a}{b}\n$$", "x = \\frac{a}{b}")}><Sigma size={16} aria-hidden /> Math</button>
            <input ref={picker} type="file" accept="image/png,image/jpeg,image/webp" hidden aria-label="Image file" onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void addImage(file);
            }} />
          </div>
          <div id={`${fieldId}-diagrams`} className="writing-tools" role="group" aria-label="Kind of diagram" hidden={!choosing}>
            {diagramTemplates.map(([name, source]) => (
              <button key={name} type="button" onClick={() => { setChoosing(false); insertBlock(`\`\`\`mermaid title="" alt=""\n${source}\n\`\`\``, "", '```mermaid title="" alt="'.length); }}>{name}</button>
            ))}
          </div>
          <textarea ref={area} id={`${fieldId}-body`} name="body" maxLength={maxSectionLength} value={text.body} aria-describedby={`${fieldId}-hint`}
            onChange={(event) => change({ body: event.target.value })}
            onSelect={(event) => {
              const before = event.currentTarget.value.slice(0, event.currentTarget.selectionStart).split("\n");
              setCaret({ line: before.length, column: before.at(-1)!.length + 1 });
            }}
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
          <p className="writing-status">
            <span>Line {caret.line}, column {caret.column}</span>
            <span>{countWords(text.body).toLocaleString("en-US")} words</span>
            {problems.length > 0 && <a className="inline-link" href={`#${fieldId}-problems`}>{problems.length} to fix</a>}
            <span className={dirty ? "unsaved" : undefined}>{saving ? "Saving…" : dirty ? "Unsaved changes" : "Saved"}</span>
          </p>
        </div>
        <p id={`${fieldId}-hint`} className="hint">Markdown: ## heading, **bold**, *italic*, `code`, - list, [link](https://…), | tables |, footnotes[^1].</p>
      </div>
      <FormMessage error={upload.error} />
      <FormMessage error={error} />
      <button type="submit" className="secondary-button">Save now</button>
      {problems.length > 0 && (
        <section aria-labelledby={`${fieldId}-problems`} className="writing-problems">
          <h2 id={`${fieldId}-problems`}>Before you publish</h2>
          <ul className="problems">{problems.map(({ message, line }) => (
            <li key={`${line}${message}`}>{line ? <button type="button" className="text-button" onClick={() => goToLine(line)}>Line {line}</button> : null} {message}</li>
          ))}</ul>
        </section>
      )}
    </form>
  );
}
