"use client";

import { useFormStatus } from "react-dom";

export function SubmitButton({ children, pending, className = "primary-button" }: {
  children: React.ReactNode; pending?: boolean; className?: string;
}) {
  const status = useFormStatus();
  const busy = pending ?? status.pending;
  return <button type="submit" className={className} disabled={busy} aria-busy={busy}>{busy ? "Please wait…" : children}</button>;
}

export function FormMessage({ error, ok }: { error?: string; ok?: string }) {
  return (
    <div aria-live="polite">
      {error ? <p className="form-message form-message--error">{error}</p> : ok ? <p className="form-message">{ok}</p> : null}
    </div>
  );
}

export function Field({ label, hint, ...input }: { label: string; hint?: string; name: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = `field-${input.name}`;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
      {hint && <p id={`${id}-hint`} className="hint">{hint}</p>}
    </div>
  );
}
