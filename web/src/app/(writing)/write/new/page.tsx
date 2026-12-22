import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { activeTopics, getProfile } from "@/articles/service";
import { requireUser } from "@/auth/session";
import { NewArticleForm } from "@/components/article-forms";

export const metadata: Metadata = { title: "New article" };

export default async function NewArticle() {
  const user = await requireUser();
  const [profile, topics] = await Promise.all([getProfile(user.id), activeTopics()]);
  if (!profile || profile.trust === "blocked") redirect("/write");
  return (
    <div className="shell workspace-page form-page">
      <h1>New article</h1>
      <NewArticleForm topics={topics} />
    </div>
  );
}
