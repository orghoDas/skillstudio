"use client";

import { startTransition, useActionState } from "react";
import { verifyAction } from "@/staff/actions";
import { Field, FormMessage, SubmitButton } from "./form";

export function VerifyForm({ children }: { children: React.ReactNode }) {
  const [state, dispatch, pending] = useActionState(verifyAction, {});
  if (state.codes) {
    return (
      <div className="stack">
        <h2>Save your recovery codes</h2>
        <p>Each code works once if you lose your device. They won’t be shown again.</p>
        <ul className="codes">{state.codes.map((code) => <li key={code}>{code}</li>)}</ul>
        <a className="primary-button" href="/ops">I’ve saved them</a>
      </div>
    );
  }
  return (
    <>
      {children}
      <form className="stack" onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => dispatch(data));
      }}>
        <Field label="Code" name="code" autoComplete="one-time-code" maxLength={40} required autoFocus />
        <FormMessage {...state} />
        <SubmitButton pending={pending}>Verify</SubmitButton>
      </form>
    </>
  );
}
