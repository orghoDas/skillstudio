import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { assessmentTitle, plural } from "@/assessments/labels";
import { requireOwnedCourse } from "@/authoring/page-access";
import { learnerPage, versionReport } from "@/authoring/reports";
import type { SearchParams } from "@/catalog/filters";
import { formatDate } from "@/certificates/code";
import { pageNumber, Pages } from "@/components/ops";
import { TableScroll } from "@/components/table-scroll";

export const metadata: Metadata = { title: "Course reports" };

const share = (part: number, whole: number) => whole ? `${Math.round(part * 100 / whole)}%` : "–";

export default async function Reports({ params, searchParams }: { params: Promise<{ courseId: string }>; searchParams: Promise<SearchParams> }) {
  const { courseId } = await params;
  const { version: latest } = await requireOwnedCourse(courseId);
  const query = await searchParams;
  const [report, roster] = await Promise.all([versionReport(courseId, query.version === undefined ? undefined : pageNumber(query.version)), learnerPage(courseId, pageNumber(query.page))]);
  return (
    <div className="shell workspace-page">
      <Link href={`/studio/${courseId}`} className="text-link"><ArrowLeft size={17} aria-hidden /> {latest.title}</Link>
      <h1>Course reports</h1>
      {!report ? <p className="empty">Reports start once the course is published.</p> : (
        <>
          <section className="workspace-section" aria-labelledby="version-title">
            <h2 id="version-title">Version {report.version.number}</h2>
            {report.versions.length > 1 && (
              <nav className="ops-nav" aria-label="Course versions">{report.versions.map(({ number, learners }) => (
                <Link key={number} href={`/studio/${courseId}/reports?version=${number}`} aria-current={number === report.version.number ? "page" : undefined}>Version {number} ({plural(learners, "learner")})</Link>
              ))}</nav>
            )}
            <dl className="figures">
              <div><dt>Learners</dt><dd>{report.version.learners}</dd></div>
              <div><dt>Finished a lesson in the last 30 days</dt><dd>{report.version.recent}</dd></div>
              <div><dt>Finished the course</dt><dd>{report.version.finished} <small>{share(report.version.finished, report.version.learners)}</small></dd></div>
              <div><dt>Certificates</dt><dd>{report.version.certificates}</dd></div>
            </dl>
          </section>
          <section className="workspace-section">
            <h2>Lessons finished</h2>
            <ol className="row-list lesson-bars">{report.lessons.map((lesson) => (
              <li key={lesson.id}><span>{lesson.title}</span>
                <div className="progress"><progress max={Math.max(report.version.learners, 1)} value={lesson.done} aria-label={`${lesson.title}: learners who finished it`} /><span>{lesson.done} of {report.version.learners}</span></div>
              </li>
            ))}</ol>
          </section>
          {report.assessments.length > 0 && (
            <section className="workspace-section">
              <h2>Quizzes and exam</h2>
              {report.assessments.map((check) => (
                <details key={check.id} className="report-check">
                  <summary><ChevronRight size={16} aria-hidden />{assessmentTitle(check.lessonTitle)}<span>{check.attempts ? `${check.passed} of ${check.learners} passed · ${plural(check.attempts, "attempt")} · average ${check.average}%` : "No attempts yet"}</span></summary>
                  <TableScroll label={`Questions in ${assessmentTitle(check.lessonTitle)}`}><table>
                    <thead><tr><th scope="col">Question</th><th scope="col">Answered correctly</th></tr></thead>
                    <tbody>{check.questions.map((question) => (
                      <tr key={question.id}><td>{question.position}. {question.prompt.length > 160 ? `${question.prompt.slice(0, 160)}…` : question.prompt}</td><td className="number">{share(question.correct, question.attempts)}</td></tr>
                    ))}</tbody>
                  </table></TableScroll>
                </details>
              ))}
            </section>
          )}
          <section className="workspace-section" aria-labelledby="learners-title">
            <div className="page-title"><h2 id="learners-title">Learners in every version</h2>
              {roster.total > 0 && <a className="secondary-button" href={`/studio/${courseId}/reports/learners.csv`} download>Download CSV</a>}</div>
            {roster.items.length ? (
              <TableScroll label="Learners"><table>
                <thead><tr><th scope="col">Learner</th><th scope="col">Version</th><th scope="col">Lessons</th><th scope="col">Best exam</th><th scope="col">Enrolled</th><th scope="col">Finished</th></tr></thead>
                <tbody>{roster.items.map((row) => (
                  <tr key={row.id}><td>{row.name}</td><td>{row.version}</td><td>{row.lessonsDone} of {row.lessonTotal}</td><td>{row.examBest === null ? "–" : `${row.examBest}%`}</td><td>{formatDate(row.enrolledAt)}</td><td>{row.completedAt ? formatDate(row.completedAt) : "–"}</td></tr>
                ))}</tbody>
              </table></TableScroll>
            ) : <p className="empty">Nobody has enrolled yet.</p>}
            <Pages page={roster.page} pageCount={roster.pageCount} href={(page) => `/studio/${courseId}/reports?${new URLSearchParams({ version: String(report.version.number), page: String(page) })}`} />
          </section>
        </>
      )}
    </div>
  );
}
