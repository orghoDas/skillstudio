import { getArticle } from "@/articles/public";
import { articleMinutes } from "@/articles/text";
import { describeArticle } from "@/components/article-map";
import { shareImage, shareSize } from "@/components/share-image";

export const alt = "What this SkillStudio article covers";
export const size = shareSize;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const article = await getArticle((await params).slug);
  if (!article) return new Response(null, { status: 404 });
  return shareImage({
    keyword: "article", title: article.title,
    rows: [["author", article.author], ["topic", article.topic], ["length", `${articleMinutes(article.sections)} min`], ["inside", describeArticle(article.sections)]],
  });
}
