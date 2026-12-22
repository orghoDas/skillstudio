import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  // Lets signed-in pages send guests back here after sign-in.
  headers.set("x-skillstudio-path", request.nextUrl.pathname + request.nextUrl.search);
  if (process.env.NODE_ENV !== "production") return NextResponse.next({ request: { headers } });

  const nonce = randomBytes(16).toString("base64");
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    `style-src 'self' 'nonce-${nonce}'`,
    "img-src 'self'",
    "frame-src https://www.youtube-nocookie.com https://player.vimeo.com",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

  // Next.js copies the nonce from the request policy onto its rendered scripts.
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

// Cover new routes by default; skip only static assets, and the picture routes, which send a stricter policy of their own.
export const config = { matcher: ["/((?!_next/static/|_next/image/|diagrams/|images/|select-arrow\\.svg$|icon\\.svg$).*)"] };
