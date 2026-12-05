import type { NextConfig } from "next";

/**
 * Where the API really lives when the browser is pointed at this app's own
 * `/api/v1` (D43) — on Vercel, the Render service's origin, e.g.
 * `https://dhaka-tesla-pool-api.onrender.com`. Read at build time.
 *
 * Proxying keeps the session cookie first-party: the browser only ever talks to
 * the Vercel host, so the API's `SameSite=Strict` cookie is sent, and browsers
 * that block third-party cookies (Safari by default) still sign in. Unset under
 * Compose and local development, where the browser calls the API directly.
 */
const apiProxyTarget = process.env.API_PROXY_TARGET?.replace(/\/+$/, "");

const nextConfig: NextConfig = {
  // Emits .next/standalone containing only the files the runtime container needs.
  output: "standalone",
  async rewrites() {
    if (!apiProxyTarget) return [];
    return [
      {
        source: "/api/v1/:path*",
        destination: `${apiProxyTarget}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
