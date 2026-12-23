"use client";

import { createContext, useContext, useEffect, useId, useState } from "react";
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

type Errors = { error?: string; field?: string; fields: Set<string> };
const ErrorContext = createContext<Errors | null>(null);

/** Lets the fields inside show an error that is about them. */
export function FieldErrors({ error, field, children }: { error?: string; field?: string; children: React.ReactNode }) {
  const [fields] = useState(() => new Set<string>());
  return <ErrorContext value={{ error, field, fields }}>{children}</ErrorContext>;
}

function useFieldError(name: string) {
  const errors = useContext(ErrorContext);
  const fields = errors?.fields;
  useEffect(() => {
    fields?.add(name);
    return () => { fields?.delete(name); };
  }, [fields, name]);
  return errors?.field === name ? errors.error : undefined;
}

/** The label above an input, its hint below, and what's wrong with it. */
function FieldFrame({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
      {error && <p id={`${id}-error`} className="field-error" role="alert"><CircleAlert size={18} aria-hidden /> <span>{error}</span></p>}
      {hint && <p id={`${id}-hint`} className="hint">{hint}</p>}
    </div>
  );
}

const described = (id: string, hint?: string, error?: string) => ({
  id, "aria-invalid": error ? true : undefined, "aria-describedby": [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(" ") || undefined,
});

export function FormMessage({ error, ok }: { error?: string; ok?: string }) {
  const errors = useContext(ErrorContext);
  // The field it's about already shows it.
  if (error && errors?.field && error === errors.error && errors.fields.has(errors.field)) return null;
  return (
    <div aria-live="polite">
      {error ? <p className="form-message form-message--error"><CircleAlert size={18} aria-hidden /> <span>{error}</span></p> : ok ? <p className="form-message"><Check size={18} aria-hidden /> <span>{ok}</span></p> : null}
    </div>
  );
}

export function Field({ label, hint, ...input }: { label: string; hint?: string; name: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const [id, error] = [useId(), useFieldError(input.name)];
  return <FieldFrame {...{ id, label, hint, error }}><input {...described(id, hint, error)} {...input} /></FieldFrame>;
}

/** A password that can be shown while typing it. */
export function PasswordField({ label, hint, ...input }: { label: string; hint?: string; name: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const [id, error] = [useId(), useFieldError(input.name)];
  const [shown, setShown] = useState(false);
  return (
    <FieldFrame {...{ id, label, hint, error }}>
      <div className="password">
        <input {...described(id, hint, error)} {...input} type={shown ? "text" : "password"} autoCapitalize="none" spellCheck={false} />
        <button type="button" aria-label={`${shown ? "Hide" : "Show"} ${label.toLowerCase()}`} onClick={() => setShown(!shown)}>{shown ? "Hide" : "Show"}</button>
      </div>
    </FieldFrame>
  );
}

export function TextArea({ label, hint, ...area }: { label: string; hint?: string; name: string } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const [id, error] = [useId(), useFieldError(area.name)];
  return <FieldFrame {...{ id, label, hint, error }}><textarea {...described(id, hint, error)} {...area} /></FieldFrame>;
}

/** With a placeholder, nothing is chosen until someone chooses it. */
export function Select({ label, options, placeholder, ...select }: { label: string; name: string; placeholder?: string; options: readonly (readonly [string, string])[] } & React.SelectHTMLAttributes<HTMLSelectElement>) {
  const [id, error] = [useId(), useFieldError(select.name)];
  return (
    <FieldFrame {...{ id, label, error }}>
      <select {...described(id, undefined, error)} {...select} {...(placeholder ? { required: true, defaultValue: select.defaultValue ?? "" } : {})}>
        {placeholder && <option value="" disabled>{placeholder}</option>}
        {options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>
    </FieldFrame>
  );
}
