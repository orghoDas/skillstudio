import { eq } from "drizzle-orm";
import { database } from "@/db/client";
import { diagrams } from "@/db/schema";

export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const hash = (await params).file.match(/^([0-9a-f]{64})\.svg$/)?.[1];
  const [diagram] = hash ? await database().select({ svg: diagrams.svg }).from(diagrams).where(eq(diagrams.hash, hash)) : [];
  if (!diagram) return new Response("Not found", { status: 404 });
  return new Response(diagram.svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      // Opened by itself, the drawing is a document: it may style itself and nothing else.
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox; frame-ancestors 'none'",
      // The address is a hash of the source, so its content never changes.
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
