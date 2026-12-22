import Link from "next/link";
import { connection } from "next/server";

export default async function NotFound() {
  // Render per request so scripts carry the nonce required by the CSP.
  await connection();
  return <div className="shell message-page"><h1>Page unavailable</h1><p>The page may have moved or may be private.</p><Link className="text-link" href="/courses">Browse the course catalog</Link></div>;
}
