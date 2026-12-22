import { formatCode, formatDate } from "@/certificates/code";

type Details = { learnerName: string; courseTitle: string; completedAt: Date; code: string };

/** A certificate as it looks on paper: the one white sheet on a black site. */
export function CertificatePaper({ learnerName, courseTitle, completedAt, code, heading: Heading = "h2" }: Details & { heading?: "h2" | "h3" }) {
  return (
    <div className="paper">
      <p className="paper-issuer">SkillStudio certificate</p>
      <p className="paper-name">{learnerName}</p>
      <p>finished the course</p>
      <Heading className="paper-course">{courseTitle}</Heading>
      <dl>
        <div><dt>Finished</dt><dd>{formatDate(completedAt)}</dd></div>
        <div><dt>Code</dt><dd className="secret">{formatCode(code)}</dd></div>
      </dl>
    </div>
  );
}
