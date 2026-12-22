import { connection } from "next/server";

export default async function LegalLayout({ children }: { children: React.ReactNode }) {
  await connection(); // Per request, so scripts carry the security policy's nonce and the contact address is current.
  return <div className="shell legal"><div className="prose">{children}</div></div>;
}
