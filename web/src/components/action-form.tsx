"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import type { ActionState } from "@/forms/fields";
import { FormMessage, SubmitButton } from "./form";
import { mayLeave, saveKey, useUnsavedForm } from "./unsaved";

type Props = {
  action: (state: ActionState, form: FormData) => Promise<ActionState>;
  values?: Record<string, string>;
  submit: React.ReactNode;
  label?: string;
  confirm?: string;
  className?: string;
  buttonClass?: string;
  clearOnSuccess?: boolean;
  disabled?: boolean;
  /** Asks before typed changes are lost, and saves with Ctrl+S or Command+S. */
  guard?: boolean;
  /** Leaves the rest of the page as it is, so unsaved text elsewhere is safe. */
  stays?: boolean;
  children?: React.ReactNode;
};

/** A form for a Server Action. Submitting by hand keeps what was typed when the action refuses. */
export function ActionForm({ action, values = {}, submit, label, confirm, className = "stack", buttonClass = "primary-button", clearOnSuccess, disabled, guard = false, stays, children }: Props) {
  const [state, dispatch, pending] = useActionState(action, {});
  const form = useRef<HTMLFormElement>(null);
  // The values sent stay the comparison only once the server has accepted them.
  const dirty = useUnsavedForm(form, guard, state.ok ? state : null);
  useEffect(() => {
    if (clearOnSuccess && state.ok) form.current?.reset();
  }, [clearOnSuccess, state]);
  return (
    <form ref={form} className={className} aria-label={label} onKeyDown={guard ? saveKey : undefined} onSubmit={async (event) => {
      event.preventDefault();
      if (pending) return;
      const target = event.currentTarget;
      if (!guard && !stays && !await mayLeave(target)) return;
      if (confirm && !window.confirm(confirm)) return;
      const data = new FormData(target);
      startTransition(() => dispatch(data));
    }}>
      {Object.entries(values).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      {children}
      <SubmitButton pending={pending} disabled={disabled} label={label} className={buttonClass}>{submit}</SubmitButton>
      {dirty && !pending && <p className="unsaved">Unsaved changes</p>}
      <FormMessage {...(dirty && state.ok ? {} : state)} />
    </form>
  );
}
