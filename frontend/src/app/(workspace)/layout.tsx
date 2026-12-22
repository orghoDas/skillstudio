import Link from "next/link";
import { requireUser } from "@/auth/session";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return (
    <>
      <nav className="shell workspace-nav" aria-label="Your workspace">
        <Link href="/learn">Learning</Link>
        <Link href="/saved">Saved</Link>
        <Link href="/account">Account</Link>
      </nav>
      {children}
    </>
  );
}
