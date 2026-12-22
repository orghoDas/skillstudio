import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { safeNext } from "@/auth/paths";
import { googleCredentials } from "@/auth/server";
import { currentUser } from "@/auth/session";
import type { SearchParams } from "@/catalog/filters";
import { SignInForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Sign in" };

const problems: Record<string, string> = {
  account_not_linked: "An account with this email exists but was never verified. Reset its password to confirm the address is yours, then sign in.",
  email_not_verified: "Google hasn’t verified that email address. Verify it with Google or sign up with a password.",
  access_denied: "Google sign-in was canceled.",
  TOKEN_EXPIRED: "That verification link has expired. Sign in to request a new one.",
  INVALID_TOKEN: "That verification link isn’t valid. Sign in to request a new one.",
};

export default async function SignIn({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const next = safeNext(params.next);
  if (await currentUser()) redirect(next);
  const error = typeof params.error === "string" ? params.error : "";
  const problem = error ? problems[error] ?? "That sign-in didn’t work. Please try again." : undefined;
  const notice = params.reset === "1" ? "Password changed. Sign in with your new password."
    : params.verified === "1" ? "Email verified. Sign in to continue." : undefined;
  return <><h1>Sign in</h1>{next.startsWith("/courses/") && <p>Enrolling is free. You’ll come straight back to the course.</p>}<SignInForm next={next} google={Boolean(googleCredentials())} problem={problem} notice={notice} /></>;
}
