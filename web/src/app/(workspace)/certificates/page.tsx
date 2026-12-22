import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/auth/session";
import { issueCertificateAction } from "@/certificates/actions";
import { formatDate } from "@/certificates/code";
import { listCertificates } from "@/certificates/service";
import { ActionForm } from "@/components/action-form";

export const metadata: Metadata = { title: "Certificates" };

export default async function Certificates() {
  const user = await requireUser();
  const courses = await listCertificates(user.id);
  const waiting = courses.some((course) => !course.certificate);
  return (
    <div className="shell workspace-page">
      <h1>Certificates</h1>
      {waiting && <p>A new certificate shows the name <strong>{user.name}</strong>, and it can’t be changed afterwards. You can update your name under <Link href="/account" className="inline-link">Account</Link> first.</p>}
      {courses.length ? (
        <ul className="row-list">{courses.map(({ enrollmentId, title, completedAt, certificate }) => (
          <li key={enrollmentId} className="certificate-row">
            <div><strong>{title}</strong><span>Finished {completedAt && formatDate(completedAt)}{certificate && !certificate.revokedAt && ` · Issued to ${certificate.learnerName}`}</span></div>
            {!certificate ? <ActionForm action={issueCertificateAction} values={{ enrollmentId }} submit="Get certificate" label={`Get certificate for ${title}`} />
              : certificate.revokedAt ? <p>This certificate was revoked.</p>
              : (
                <div className="button-row">
                  <a className="primary-button" href={`/certificates/${certificate.id}/pdf`} aria-label={`Download PDF for ${title}`}>Download PDF</a>
                  <Link className="secondary-button" href={`/verify/${certificate.code}`} aria-label={`Public page for ${title}`}>Public page</Link>
                </div>
              )}
          </li>
        ))}</ul>
      ) : <p className="empty">Finish a course to get its certificate.</p>}
    </div>
  );
}
