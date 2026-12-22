import { levels } from "@/db/schema";

export const levelLabels = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
} as const;

export type SearchParams = Record<string, string | string[] | undefined>;
type Level = keyof typeof levelLabels;

export type CatalogFilters = {
  query: string;
  category: string;
  level: Level | "";
  sort: "shortest" | "";
  page: number;
};

function one(value: SearchParams[string]) {
  return typeof value === "string" ? value : "";
}

export function parseFilters(params: SearchParams): CatalogFilters {
  // PostgreSQL text cannot contain null characters.
  const query = one(params.q).replaceAll("\0", "").trim().slice(0, 100);
  const categoryValue = one(params.category);
  const category = /^[a-z0-9-]{1,80}$/.test(categoryValue) ? categoryValue : "";
  const levelValue = one(params.level);
  const level = levels.find((value) => value === levelValue) ?? "";
  const sort = one(params.sort) === "shortest" ? "shortest" : "";
  const pageValue = Number(one(params.page));
  const page = Number.isSafeInteger(pageValue) && pageValue > 0 ? pageValue : 1;
  return { query, category, level, sort, page };
}

export function catalogHref(filters: CatalogFilters, changes: Partial<CatalogFilters> = {}) {
  const { query, category, level, sort, page } = { ...filters, ...changes };
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (category) params.set("category", category);
  if (level) params.set("level", level);
  if (sort) params.set("sort", sort);
  if (page > 1) params.set("page", String(page));
  return params.size ? `/courses?${params}` : "/courses";
}

export function formatDuration(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder ? `${hours} h ${remainder} min` : `${hours} h`;
}

export function formatLevel(level: Level) {
  return levelLabels[level];
}
