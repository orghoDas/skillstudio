import { currentUser } from "@/auth/session";
import { findImage } from "@/content/images";
import { database } from "@/db/client";
import { isId } from "@/forms/fields";
import { hasFreshMfa, staffPermissions } from "@/staff/permissions";

/** Moderators still need to see what they removed. */
async function canModerate() {
  const user = await currentUser();
  return Boolean(user && (await staffPermissions(database(), user.id)).permissions.has("articles_moderate") && await hasFreshMfa(user.sessionId));
}

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const image = isId(id) ? await findImage(id) : null;
  const picture = image && (!image.removed || await canModerate()) ? await image.read() : null;
  if (!image || !picture) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(picture, {
    headers: {
      "Content-Type": "image/webp",
      "Content-Security-Policy": "default-src 'none'; sandbox; frame-ancestors 'none'",
      // Short enough that removing an article soon removes its images from caches too.
      "Cache-Control": image.removed ? "private, no-store" : "public, max-age=3600",
    },
  });
}
