import { getImage } from "@/content/images";
import { isId } from "@/forms/fields";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const picture = isId(id) ? await getImage(id) : null;
  if (!picture) return new Response("Not found", { status: 404 });
  return new Response(picture, {
    headers: {
      "Content-Type": "image/webp",
      "Content-Security-Policy": "default-src 'none'; sandbox; frame-ancestors 'none'",
      // Short enough that removing an article soon removes its images from caches too.
      "Cache-Control": "public, max-age=3600",
    },
  });
}
