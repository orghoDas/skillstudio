import type { Metadata } from "next";
import Link from "next/link";
import type { SearchParams } from "@/articles/filters";
import { ResetPasswordForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Choose a new password", referrer: "no-referrer" };

export default async function ResetPassword({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { token } = await searchParams;
  if (typeof token !== "string" || !token) {
    return <><h1>Link expired</h1><p>This reset link has expired or was already used.</p><Link className="text-link" href="/forgot-password">Request a new link</Link></>;
  }
  return <><h1>Choose a new password</h1><ResetPasswordForm token={token} /></>;
}
