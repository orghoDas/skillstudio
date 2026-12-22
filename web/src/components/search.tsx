import { Search as SearchIcon } from "lucide-react";

const kinds = {
  articles: { action: "/articles", name: "Article search", label: "Search articles", placeholder: "Search every article", button: "Search" },
  courses: { action: "/courses", name: "Course search", label: "Search courses", placeholder: "Search by name or topic", button: "Find a course" },
};

export function Search({ kind = "articles", initial = "" }: { kind?: keyof typeof kinds; initial?: string }) {
  const { action, name, label, placeholder, button } = kinds[kind];
  return (
    <form action={action} className="search" role="search" aria-label={name} key={initial}>
      <label htmlFor="search-query" className="visually-hidden">{label}</label>
      <SearchIcon size={20} aria-hidden />
      <input id="search-query" name="q" type="search" defaultValue={initial} maxLength={100} placeholder={placeholder} />
      <button type="submit">{button}</button>
    </form>
  );
}
