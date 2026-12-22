import Link from "next/link";
import { connection } from "next/server";
import { currentUser } from "@/auth/session";

export async function SiteNav() {
  await connection(); // Outside the catch below, which would hide Next.js’s own signal.
  // The public catalog should still load if the session can't be read.
  const user = await currentUser().catch((error: unknown) => {
    console.error("Session lookup failed:", error instanceof Error ? error.message : "unknown error");
    return null;
  });
  return (
    <nav aria-label="Main navigation" className="main-nav">
      <Link href="/courses" className="nav-link">Courses</Link>
      {user ? (
        <>
          <Link href="/learn" className="nav-link">My learning</Link>
          <Link href="/account" className="nav-link">Account</Link>
        </>
      ) : <Link href="/sign-in" className="nav-link">Sign in</Link>}
    </nav>
  );
}
