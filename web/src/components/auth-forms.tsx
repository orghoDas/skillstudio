"use client";

import Link from "next/link";
import { useState } from "react";
import { authClient, authMessage } from "@/auth/client";
import { withNext } from "@/auth/paths";
import { Field, FormMessage, PasswordField, SubmitButton } from "./form";
import { tabsKey } from "./open-tabs";
import { forgetDrafts } from "./unsaved";

type Failure = { code?: string; status: number };

function useSubmit(send: (form: FormData) => Promise<Failure | null | undefined>) {
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setFailure(null);
    try {
      setFailure(await send(form) ?? null);
    } catch {
      setFailure({ status: 0 });
    }
    setPending(false);
  }
  return { pending, failure, onSubmit };
}

const text = (form: FormData, name: string) => String(form.get(name) ?? "");
const verifiedURL = (next: string) => withNext("/sign-in?verified=1", next);

function GoogleButton({ next }: { next: string }) {
  const { pending, failure, onSubmit } = useSubmit(async () => {
    const { error } = await authClient.signIn.social({
      provider: "google", callbackURL: next, errorCallbackURL: withNext("/sign-in", next),
    });
    return error;
  });
  return (
    <form onSubmit={onSubmit} className="google-form">
      <SubmitButton pending={pending} className="secondary-button">Continue with Google</SubmitButton>
      <FormMessage error={failure ? authMessage(failure) : undefined} />
      <p className="divider"><span>or use email</span></p>
    </form>
  );
}

function ResendVerification({ email, next }: { email: string; next: string }) {
  const [sent, setSent] = useState(false);
  const { pending, failure, onSubmit } = useSubmit(async () => {
    const { error } = await authClient.sendVerificationEmail({ email, callbackURL: verifiedURL(next) });
    setSent(!error);
    return error;
  });
  return (
    <form onSubmit={onSubmit} className="stack">
      <SubmitButton pending={pending} className="secondary-button">Send the link again</SubmitButton>
      <FormMessage error={failure ? authMessage(failure) : undefined} ok={sent ? "Sent. Check your inbox and spam folder." : undefined} />
    </form>
  );
}

export function SignInForm({ next, google, notice, problem }: { next: string; google: boolean; notice?: string; problem?: string }) {
  const [unverified, setUnverified] = useState("");
  const { pending, failure, onSubmit } = useSubmit(async (form) => {
    const email = text(form, "email");
    const { error } = await authClient.signIn.email({ email, password: text(form, "password") });
    setUnverified(error?.code === "EMAIL_NOT_VERIFIED" ? email : "");
    // A full load refreshes the header and every cached page for the new session.
    if (!error) window.location.assign(next);
    return error;
  });
  if (unverified) {
    return (
      <div className="stack">
        <p>Verify your email before signing in. Open the link we sent to <strong>{unverified}</strong>, or request a new one.</p>
        <ResendVerification email={unverified} next={next} />
        <button className="text-button" onClick={() => setUnverified("")}>Back to sign in</button>
      </div>
    );
  }
  return (
    <>
      <FormMessage ok={notice} error={problem} />
      {google && <GoogleButton next={next} />}
      <form onSubmit={onSubmit} className="stack">
        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <PasswordField label="Password" name="password" autoComplete="current-password" required />
        <FormMessage error={failure ? authMessage(failure) : undefined} />
        <SubmitButton pending={pending}>Sign in</SubmitButton>
      </form>
      <p className="form-links"><Link href="/forgot-password">Forgot your password?</Link><Link href={withNext("/sign-up", next)}>Create an account</Link></p>
    </>
  );
}

export function SignUpForm({ next, google }: { next: string; google: boolean }) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const { pending, failure, onSubmit } = useSubmit(async (form) => {
    const address = text(form, "email");
    const { error } = await authClient.signUp.email({
      name: text(form, "name"), email: address, password: text(form, "password"), callbackURL: verifiedURL(next),
    });
    if (!error) { setEmail(address); setName(text(form, "name")); }
    return error;
  });
  if (email) {
    return (
      <div className="stack" role="status">
        <h2>Check your inbox</h2>
        <p>We sent a message to <strong>{email}</strong>. Open its link within one hour to finish.</p>
        <ResendVerification email={email} next={next} />
        <button type="button" className="text-button" onClick={() => setEmail("")}>Use a different email</button>
      </div>
    );
  }
  return (
    <>
      {google && <GoogleButton next={next} />}
      <form onSubmit={onSubmit} className="stack">
        <Field label="Name" name="name" autoComplete="name" defaultValue={name} maxLength={80} required />
        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <PasswordField label="Password" name="password" autoComplete="new-password" minLength={10} maxLength={128} hint="At least 10 characters." required />
        <FormMessage error={failure ? authMessage(failure) : undefined} />
        <SubmitButton pending={pending}>Create account</SubmitButton>
      </form>
      <p className="form-links"><Link href={withNext("/sign-in", next)}>Already have an account? Sign in</Link></p>
    </>
  );
}

export function ForgotPasswordForm() {
  const [sent, setSent] = useState(false);
  const { pending, failure, onSubmit } = useSubmit(async (form) => {
    const { error } = await authClient.requestPasswordReset({ email: text(form, "email"), redirectTo: "/reset-password" });
    setSent(!error);
    return error;
  });
  if (sent) return <p role="status">If that address has an account, a reset link is on its way. It works for one hour.</p>;
  return (
    <form onSubmit={onSubmit} className="stack">
      <Field label="Email" name="email" type="email" autoComplete="email" required />
      <FormMessage error={failure ? authMessage(failure) : undefined} />
      <SubmitButton pending={pending}>Send reset link</SubmitButton>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const { pending, failure, onSubmit } = useSubmit(async (form) => {
    const { error } = await authClient.resetPassword({ newPassword: text(form, "password"), token });
    if (!error) window.location.assign("/sign-in?reset=1");
    return error;
  });
  return (
    <form onSubmit={onSubmit} className="stack">
      <PasswordField label="New password" name="password" autoComplete="new-password" minLength={10} maxLength={128} hint="At least 10 characters. This signs you out everywhere." required />
      <FormMessage error={failure ? authMessage(failure) : undefined} />
      <SubmitButton pending={pending}>Save new password</SubmitButton>
      {failure?.code === "INVALID_TOKEN" && <Link className="text-link" href="/forgot-password">Request a new link</Link>}
    </form>
  );
}

export function ProfileForm({ name }: { name: string }) {
  const [saved, setSaved] = useState(false);
  const { pending, failure, onSubmit } = useSubmit(async (form) => {
    setSaved(false);
    const { error } = await authClient.updateUser({ name: text(form, "name") });
    setSaved(!error);
    return error;
  });
  return (
    <form onSubmit={onSubmit} className="stack">
      <Field label="Name" name="name" autoComplete="name" defaultValue={name} maxLength={80} required />
      <FormMessage error={failure ? authMessage(failure) : undefined} ok={saved ? "Name saved" : undefined} />
      <SubmitButton pending={pending} className="secondary-button">Save name</SubmitButton>
    </form>
  );
}

export function ChangePasswordForm() {
  const [saved, setSaved] = useState(0);
  const { pending, failure, onSubmit } = useSubmit(async (form) => {
    const { error } = await authClient.changePassword({
      currentPassword: text(form, "currentPassword"), newPassword: text(form, "newPassword"), revokeOtherSessions: true,
    });
    if (!error) setSaved((count) => count + 1);
    return error;
  });
  return (
    <form onSubmit={onSubmit} className="stack" key={saved}>
      <PasswordField label="Current password" name="currentPassword" autoComplete="current-password" required />
      <PasswordField label="New password" name="newPassword" autoComplete="new-password" minLength={10} maxLength={128} hint="At least 10 characters. This signs out your other devices." required />
      <FormMessage error={failure ? authMessage(failure) : undefined} ok={saved ? "Password changed" : undefined} />
      <SubmitButton pending={pending} className="secondary-button">Change password</SubmitButton>
    </form>
  );
}

export function SignOutForms() {
  const leave = (everywhere: boolean) => async () => {
    if (everywhere) {
      const { error } = await authClient.revokeSessions();
      if (error) return error;
    }
    const { error } = await authClient.signOut();
    if (!error) {
      try { sessionStorage.removeItem(tabsKey); } catch { /* Nothing was stored. */ }
      forgetDrafts();
      window.location.assign("/");
    }
    return error;
  };
  const here = useSubmit(leave(false));
  const everywhere = useSubmit(leave(true));
  const failure = here.failure ?? everywhere.failure;
  return (
    <div className="stack">
      <div className="button-row">
        <form onSubmit={here.onSubmit}><SubmitButton pending={here.pending} className="secondary-button">Sign out</SubmitButton></form>
        <form onSubmit={everywhere.onSubmit}><SubmitButton pending={everywhere.pending} className="secondary-button">Sign out everywhere</SubmitButton></form>
      </div>
      <FormMessage error={failure ? authMessage(failure) : undefined} />
    </div>
  );
}
