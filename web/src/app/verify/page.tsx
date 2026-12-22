import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { SearchParams } from "@/catalog/filters";
import { parseCode } from "@/certificates/code";
import { VerifyCertificateForm } from "@/components/verify-certificate-form";

export const metadata: Metadata = { title: "Verify a certificate" };

export default async function VerifyPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { code } = await searchParams;
  const parsed = typeof code === "string" ? parseCode(code) : null;
  if (parsed) redirect(`/verify/${parsed}`);
  return (
    <div className="shell auth-page">
      <div className="auth-panel">
        <h1>Verify a certificate</h1>
        <p>Enter the code printed on the certificate.</p>
        <VerifyCertificateForm />
        {code !== undefined && <p className="form-message form-message--error" role="alert">Codes have 16 letters and numbers. Check it and try again.</p>}
      </div>
    </div>
  );
}
