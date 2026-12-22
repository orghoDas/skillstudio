"use client";

import { useId } from "react";
import { useFormStatus } from "react-dom";
import { Check, CircleAlert } from "lucide-react";

export function SubmitButton({ children, pending, disabled, label, className = "primary-button" }: {
  children: React.ReactNode; pending?: boolean; disabled?: boolean; label?: string; className?: string;
}) {
  const status = useFormStatus();
  const busy = pending ?? status.pending;
  // Disabling the button someone just pressed would drop their place on the page, so while busy it only ignores presses.
  return <button type="submit" className={className} disabled={disabled && !busy} aria-disabled={busy || undefined} aria-busy={busy} aria-label={label} onClick={(event) => { if (busy) event.preventDefault(); }}>{busy ? "Please wait…" : children}</button>;
}

export function FormMessage({ error, ok }: { error?: string; ok?: string }) {
  return (
    <div aria-live="polite">
      {error ? <p className="form-message form-message--error"><CircleAlert size={18} aria-hidden /> <span>{error}</span></p> : ok ? <p className="form-message"><Check size={18} aria-hidden /> <span>{ok}</span></p> : null}
    </div>
  );
}

export function Field({ label, hint, ...input }: { label: string; hint?: string; name: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
      {hint && <p id={`${id}-hint`} className="hint">{hint}</p>}
    </div>
  );
}

export function TextArea({ label, hint, ...area }: { label: string; hint?: string; name: string } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <textarea id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...area} />
      {hint && <p id={`${id}-hint`} className="hint">{hint}</p>}
    </div>
  );
}

export function Select({ label, options, ...select }: { label: string; name: string; options: readonly (readonly [string, string])[] } & React.SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} {...select}>{options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select>
    </div>
  );
}
