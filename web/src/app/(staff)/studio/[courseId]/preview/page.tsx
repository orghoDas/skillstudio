import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireOwnedCourse } from "@/authoring/page-access";
import { VersionContent } from "@/components/lesson-content";

export const metadata: Metadata = { title: "Preview course" };

export default async function PreviewCourse({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  const { version, modules, sets } = await requireOwnedCourse(courseId);
  return (
    <div className="shell workspace-page">
      <Link href={`/studio/${courseId}`} className="text-link"><ArrowLeft size={17} aria-hidden /> Back to editor</Link>
      <h1>{version.title}</h1>
      <VersionContent version={version} modules={modules} sets={sets} />
    </div>
  );
}
