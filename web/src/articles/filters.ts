export type SearchParams = Record<string, string | string[] | undefined>;
export type ArticleFilters = { query: string; topic: string; sort: "updated" | ""; page: number };

const one = (value: SearchParams[string]) => typeof value === "string" ? value : "";

export function parseFilters(params: SearchParams): ArticleFilters {
  // PostgreSQL text cannot contain null characters.
  const query = one(params.q).replaceAll("\0", "").trim().slice(0, 100);
  const topic = /^[a-z0-9-]{1,80}$/.test(one(params.topic)) ? one(params.topic) : "";
  const page = Number(one(params.page));
  return { query, topic, sort: one(params.sort) === "updated" ? "updated" : "", page: Number.isSafeInteger(page) && page > 0 ? page : 1 };
}

/** The address of a list of articles. A topic's own page keeps its topic in the path. */
export function listHref(filters: ArticleFilters, changes: Partial<ArticleFilters> = {}, base = "/articles") {
  const { query, topic, sort, page } = { ...filters, ...changes };
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (topic && base === "/articles") params.set("topic", topic);
  if (sort) params.set("sort", sort);
  if (page > 1) params.set("page", String(page));
  return params.size ? `${base}?${params}` : base;
}
