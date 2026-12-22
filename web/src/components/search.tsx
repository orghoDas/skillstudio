import { Search as SearchIcon } from "lucide-react";

export function Search({ initial = "" }: { initial?: string }) {
  return (
    <form action="/articles" className="search" role="search" aria-label="Article search" key={initial}>
      <label htmlFor="search-query" className="visually-hidden">Search articles</label>
      <SearchIcon size={20} aria-hidden />
      <input id="search-query" name="q" type="search" defaultValue={initial} maxLength={100} placeholder="Search every article" />
      <button type="submit">Search</button>
    </form>
  );
}
