import { currentUser } from "@/auth/session";
import { addImage, ImageError, maxUpload } from "@/content/images";
import { isId } from "@/forms/fields";
import { consumeRateLimit } from "@/security/rate-limit";

const refuse = (status: number, error: string) => Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

/** Takes the file itself as the body. The type is checked from its content, not from what the browser says. */
export async function POST(request: Request, { params }: { params: Promise<{ articleId: string }> }) {
  // Another site can't make a signed-in author upload something.
  if (request.headers.get("origin") !== new URL(process.env.BETTER_AUTH_URL ?? request.url).origin) return refuse(403, "Uploads must come from this site.");
  const user = await currentUser();
  if (!user) return refuse(401, "Your session ended. Sign in again in another tab, then retry.");
  const { articleId } = await params;
  if (!isId(articleId)) return refuse(404, "You can’t edit this article.");
  if (!(Number(request.headers.get("content-length")) <= maxUpload)) return refuse(413, "Images can be up to 4 MB.");
  if (!await consumeRateLimit(`image:${user.id}`, 40, 10 * 60_000)) return refuse(429, "Too many uploads at once. Wait a few minutes and try again.");
  try {
    return Response.json(await addImage(user.id, articleId, Buffer.from(await request.arrayBuffer())), { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof ImageError) return refuse(400, error.message);
    throw error;
  }
}
