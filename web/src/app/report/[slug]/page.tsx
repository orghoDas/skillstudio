import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getArticle } from "@/articles/public";
import { reportArticleAction } from "@/articles/reader-actions";
import { reasonLabels } from "@/articles/text";
import { requireUser } from "@/auth/session";
import { ActionForm } from "@/components/action-form";
import { Select, TextArea } from "@/components/form";

export const metadata: Metadata = { title: "Report an article", robots: { index: false } };

export default async function Report({ params }: { params: Promise<{ slug: string }> }) {
  await requireUser();
  const article = await getArticle((await params).slug) ?? notFound();
  return (
    <div className="shell workspace-page form-page">
      <Link href={`/articles/${article.slug}`} className="text-link"><ArrowLeft size={17} aria-hidden /> {article.title}</Link>
      <h1>Report this article</h1>
      <p>Our staff read every report against the <Link className="inline-link" href="/rules">content rules</Link>. The author isn’t told who sent it.</p>
      <ActionForm action={reportArticleAction} values={{ article: article.slug }} submit="Send report" clearOnSuccess>
        <Select label="What’s wrong?" name="reason" placeholder="Choose a reason" options={Object.entries(reasonLabels)} />
        <TextArea label="Details" name="note" rows={4} maxLength={1000} hint="Say which section, and link to the original if it was copied." />
      </ActionForm>
    </div>
  );
}
