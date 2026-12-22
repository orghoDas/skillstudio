import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { setRevokedAction } from "@/certificates/actions";
import { formatCode } from "@/certificates/code";
import { getCertificate } from "@/certificates/service";
import { ActionForm } from "@/components/action-form";
import { TextArea } from "@/components/form";
import { isId } from "@/forms/fields";
import { requireStaff } from "@/staff/access";
import { formatTime } from "@/staff/labels";

export const metadata: Metadata = { title: "Certificate" };

export default async function OpsCertificate({ params }: { params: Promise<{ certificateId: string }> }) {
  const staff = await requireStaff("certificates_manage");
  const { certificateId } = await params;
  const certificate = isId(certificateId) ? await getCertificate(certificateId) : null;
  if (!certificate) notFound();
  const revoked = Boolean(certificate.revokedAt);
  return (
    <div className="shell workspace-page form-page">
      <Link href="/ops/certificates" className="text-link"><ArrowLeft size={17} aria-hidden /> Certificates</Link>
      <div>
        <h1>{certificate.learnerName}</h1>
        <p className="status-line">{certificate.courseTitle} · {certificate.email}</p>
        <p className="status-line">{formatCode(certificate.code)} · Issued {formatTime(certificate.issuedAt)}{certificate.revokedAt && ` · Revoked ${formatTime(certificate.revokedAt)}`}</p>
      </div>
      {certificate.userId === staff.id && !staff.superuser ? <p className="notice">You can’t change your own certificate.</p> : (
        <ActionForm key={String(revoked)} action={setRevokedAction} values={{ certificateId, change: revoked ? "restore" : "revoke" }}
          submit={revoked ? "Restore certificate" : "Revoke certificate"} buttonClass={revoked ? "secondary-button" : "danger-button"}
          confirm={revoked ? "Restore this certificate? It will verify as valid again." : "Revoke this certificate? It stops verifying and can’t be downloaded."}>
          <TextArea label="Reason" name="reason" rows={3} maxLength={500} hint="Kept in the audit history. The learner doesn’t see it." required />
        </ActionForm>
      )}
    </div>
  );
}
