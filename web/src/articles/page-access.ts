import "server-only";

import { notFound } from "next/navigation";
import { requireUser } from "@/auth/session";
import { isId } from "@/forms/fields";
import { getOwnedArticle } from "./service";

/** Use at the top of every page about one article. Anyone but its author sees a 404. */
export async function requireOwnedArticle(articleId: string) {
  const user = await requireUser();
  return (isId(articleId) ? await getOwnedArticle(user.id, articleId) : null) ?? notFound();
}
