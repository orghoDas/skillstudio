"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import type { ActionState } from "@/forms/fields";
import { FormMessage, SubmitButton } from "./form";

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
  children?: React.ReactNode;
};

/** A form for a Server Action. Submitting by hand keeps what was typed when the action refuses. */
export function ActionForm({ action, values = {}, submit, label, confirm, className = "stack", buttonClass = "primary-button", clearOnSuccess, disabled, children }: Props) {
  const [state, dispatch, pending] = useActionState(action, {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (clearOnSuccess && state.ok) form.current?.reset();
  }, [clearOnSuccess, state]);
  return (
    <form ref={form} className={className} aria-label={label} onSubmit={(event) => {
      event.preventDefault();
      if (confirm && !window.confirm(confirm)) return;
      const data = new FormData(event.currentTarget);
      startTransition(() => dispatch(data));
    }}>
      {Object.entries(values).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      {children}
      <SubmitButton pending={pending} disabled={disabled} label={label} className={buttonClass}>{submit}</SubmitButton>
      <FormMessage {...state} />
    </form>
  );
}
