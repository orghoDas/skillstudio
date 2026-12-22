import type { Metadata } from "next";
import { connection } from "next/server";
import { ForgotPasswordForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Reset your password" };

export default async function ForgotPassword() {
  await connection(); // Scripts need the per-request nonce.
  return <><h1>Reset your password</h1><p>Enter your email and we’ll send you a link. You can also use this to add a password to a Google account.</p><ForgotPasswordForm /></>;
}
