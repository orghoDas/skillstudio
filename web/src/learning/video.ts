const id = /^[A-Za-z0-9_-]{6,20}$/;

/** Turns a YouTube or Vimeo link into an embed URL the page policy allows, or null. */
export function videoEmbedUrl(value: string | null) {
  if (!value || !URL.canParse(value)) return null;
  const url = new URL(value);
  if (url.protocol !== "https:") return null;
  const host = url.hostname.replace(/^(www|m)\./, "");
  const parts = url.pathname.split("/").filter(Boolean);

  if (host === "youtu.be" || host === "youtube.com" || host === "youtube-nocookie.com") {
    const video = host === "youtu.be" ? parts[0]
      : parts[0] === "watch" ? url.searchParams.get("v")
      : ["embed", "shorts", "live"].includes(parts[0]) ? parts[1] : null;
    return video && id.test(video) ? `https://www.youtube-nocookie.com/embed/${video}` : null;
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const video = parts[0] === "video" ? parts[1] : parts[0];
    return video && /^\d+$/.test(video) ? `https://player.vimeo.com/video/${video}` : null;
  }
  return null;
}
