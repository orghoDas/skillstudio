import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { safeNext } from "@/auth/paths";
import { googleCredentials } from "@/auth/server";
import { currentUser } from "@/auth/session";
import type { SearchParams } from "@/catalog/filters";
import { SignUpForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Create an account" };

export default async function SignUp({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const next = safeNext((await searchParams).next);
  if (await currentUser()) redirect(next);
  return <><h1>Create an account</h1>{next.startsWith("/courses/") && <p>Enrolling is free. You’ll come straight back to the course.</p>}<SignUpForm next={next} google={Boolean(googleCredentials())} /></>;
}
