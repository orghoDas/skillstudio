import type { NextConfig } from "next";

const config: NextConfig = {
  // Certificates are drawn on the server with these fonts.
  serverExternalPackages: ["pdfkit", "fontkit"],
  outputFileTracingIncludes: { "/*": ["./node_modules/geist/dist/fonts/geist-sans/Geist-{Regular,Bold}.ttf"] },
  poweredByHeader: false,
  turbopack: { root: process.cwd() },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    }];
  },
};

export default config;
