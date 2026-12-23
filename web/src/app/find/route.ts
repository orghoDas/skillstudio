import { parseFilters } from "@/articles/filters";
import { quickFind } from "@/articles/public";

/** Search results for the go-to box, from everything guests can read. */
export async function GET(request: Request) {
  const { query } = parseFilters({ q: new URL(request.url).searchParams.get("q") ?? undefined });
  return Response.json(query.length > 1 ? await quickFind(query) : { articles: [], authors: [] }, { headers: { "Cache-Control": "no-store" } });
}
