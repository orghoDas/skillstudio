"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ActionState } from "@/forms/fields";
import { FieldErrors, FormMessage } from "./form";
import { contents, saveKey, useAutosave } from "./unsaved";

type Props = { action: (state: ActionState, form: FormData) => Promise<ActionState>; values: Record<string, string>; label: string; children: React.ReactNode };

/** A form that saves itself shortly after someone stops typing, like the section editor. */
export function AutosaveForm({ action, values, label, children }: Props) {
  const [state, setState] = useState<ActionState>({});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const live = useRef({ saved: undefined as string | undefined, running: undefined as Promise<boolean> | undefined, timer: undefined as ReturnType<typeof setTimeout> | undefined });

  /** Saves until nothing typed is left over. Only one save runs at a time. */
  const save = useCallback(() => live.current.running ??= (async () => {
    const now = live.current;
    const field = form.current;
    await null; // Lets "running" be set first, so clearing it below always comes after.
    clearTimeout(now.timer);
    if (field) setSaving(true);
    try {
      while (field?.isConnected && contents(field) !== now.saved) {
        const missing = field.querySelector<HTMLInputElement>(":is(input, select, textarea):invalid");
        if (missing) {
          setState({ error: `${missing.labels?.[0]?.textContent ?? "This"} is needed before we can save.`, field: missing.name });
          return false;
        }
        const sent = contents(field);
        const result = await action({}, new FormData(field)).catch(() => null);
        if (!result?.ok) {
          setState(result ?? { error: "Couldn’t save. What you typed is still here, and we’ll keep trying." });
          if (!result) now.timer = setTimeout(save, 8000);
          return false;
        }
        now.saved = sent;
        setState(result);
      }
      return true;
    } finally {
      now.running = undefined;
      setSaving(false);
      if (field?.isConnected) setDirty(contents(field) !== now.saved);
    }
  })(), [action]);
  useAutosave(form, dirty, save);

  useEffect(() => {
    const now = live.current;
    now.saved ??= contents(form.current!);
    return () => clearTimeout(now.timer);
  }, []);

  const typed = () => {
    setDirty(contents(form.current!) !== live.current.saved);
    clearTimeout(live.current.timer);
    live.current.timer = setTimeout(save, 900);
  };
  return (
    <FieldErrors error={state.error} field={state.field}>
      <form ref={form} className="stack" aria-label={label} onKeyDown={saveKey} onInput={typed} onSubmit={(event) => { event.preventDefault(); void save(); }}>
        {Object.entries(values).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
        {children}
        <p className={dirty ? "unsaved" : "hint"} role="status">{saving ? "Saving…" : state.error ? "Not saved" : dirty ? "Unsaved changes" : state.ok ?? "Changes save by themselves."}</p>
        <FormMessage error={state.error} />
      </form>
    </FieldErrors>
  );
}
