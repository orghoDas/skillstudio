import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";

export const metadata: Metadata = { title: "Page unavailable" };

export default async function NotFound() {
  // Render per request so scripts carry the nonce required by the CSP.
  await connection();
  return <div className="shell message-page"><h1>Page unavailable</h1><p>The page may have moved or may be private.</p><div className="button-row"><Link className="primary-button" href="/courses">Browse the course catalog</Link><Link className="secondary-button" href="/learn">My learning</Link></div></div>;
}
