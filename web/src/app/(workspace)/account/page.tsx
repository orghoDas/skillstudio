import type { Metadata } from "next";
import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { requireUser } from "@/auth/session";
import { ChangePasswordForm, ProfileForm, SignOutForms } from "@/components/auth-forms";
import { database } from "@/db/client";
import { accounts } from "@/db/schema";

export const metadata: Metadata = { title: "Account" };

export default async function Account() {
  const user = await requireUser();
  const [password] = await database().select({ id: accounts.id }).from(accounts)
    .where(and(eq(accounts.userId, user.id), eq(accounts.providerId, "credential")));
  return (
    <div className="shell workspace-page account-page">
      <h1>Account</h1>
      <p>Signed in as {user.email}</p>
      <section className="workspace-section"><h2>Profile</h2><ProfileForm name={user.name} /></section>
      <section className="workspace-section">
        <h2>Password</h2>
        {password ? <ChangePasswordForm /> : <p>You sign in with Google. <Link className="inline-link" href="/forgot-password">Add a password</Link> to sign in with email too.</p>}
      </section>
      <section className="workspace-section"><h2>Sessions</h2><SignOutForms /></section>
    </div>
  );
}
