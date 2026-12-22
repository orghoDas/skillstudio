/** Returns a path inside this app, or the fallback when the value could leave it. */
export function safeNext(value: unknown, fallback = "/library") {
  if (typeof value !== "string" || !/^\/(?![/\\])[^\\\s\u0000-\u001f]*$/.test(value)) return fallback;
  const url = new URL(value, "http://app.invalid");
  if (url.origin !== "http://app.invalid") return fallback;
  return url.pathname + url.search;
}

export function withNext(path: string, next: string) {
  return next === "/library" ? path : `${path}${path.includes("?") ? "&" : "?"}next=${encodeURIComponent(next)}`;
}
