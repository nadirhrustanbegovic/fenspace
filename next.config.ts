import type { NextConfig } from "next";

/**
 * Baseline security headers. A strict Content-Security-Policy (nonce-based, compatible
 * with Partial Prerendering) and HSTS are scheduled for the hardening phase; HSTS is
 * normally set by the reverse proxy that terminates TLS.
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // The MySQL driver runs with Node's own `require` instead of being bundled.
  serverExternalPackages: ["mysql2"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Study Notes and Course Q&A used to have their own course lists; both now live under
  // Courses (D-38). Query strings such as ?q= are passed on automatically.
  async redirects() {
    return [
      { source: "/notes", destination: "/courses", permanent: true },
      { source: "/qa", destination: "/courses", permanent: true },
    ];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
