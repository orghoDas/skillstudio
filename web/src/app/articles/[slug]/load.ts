import { cache } from "react";
import { readerState } from "@/articles/library";
import { getArticle } from "@/articles/public";
import { currentUser } from "@/auth/session";

/** One article and what the reader has done with it, loaded once for the page and its metadata. */
export const loadArticle = cache(getArticle);

export async function loadReader(articleId: string) {
  const user = await currentUser();
  return user ? { userId: user.id, ...await readerState(user.id, articleId) } : null;
}
