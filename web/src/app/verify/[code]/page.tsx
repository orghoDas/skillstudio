import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { formatCode, formatDate } from "@/certificates/code";
import { verifyCertificate } from "@/certificates/service";
import { clientAddress } from "@/security/client-address";
import { consumeRateLimit } from "@/security/rate-limit";

export const metadata: Metadata = { title: "Certificate check", robots: { index: false } };

export default async function VerifyResult({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const allowed = await consumeRateLimit(`verify:${clientAddress(await headers())}`, 30, 60_000);
  const result = allowed ? await verifyCertificate(code) : { state: "limited" as const };
  return (
    <div className="shell auth-page">
      <div className="auth-panel">
        {result.state === "valid" ? (
          <>
            <h1>Valid certificate</h1>
            <dl className="certificate-facts">
              <div><dt>Learner</dt><dd>{result.learnerName}</dd></div>
              <div><dt>Course</dt><dd>{result.courseTitle}</dd></div>
              <div><dt>Finished</dt><dd>{formatDate(result.completedAt)}</dd></div>
              <div><dt>Code</dt><dd className="secret">{formatCode(result.code)}</dd></div>
            </dl>
            <p>Check that these details match the certificate you were given.</p>
          </>
        ) : result.state === "revoked" ? <><h1>No longer valid</h1><p>This certificate was issued by SkillStudio but has been revoked.</p></>
          : result.state === "limited" ? <><h1>Too many checks</h1><p>Wait a minute and reload this page.</p></>
          : <><h1>No match</h1><p>No SkillStudio certificate has this code.</p></>}
        <Link href="/verify" className="text-link">Check another code</Link>
      </div>
    </div>
  );
}
