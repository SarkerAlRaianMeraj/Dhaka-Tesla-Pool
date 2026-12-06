/**
 * The public origin of the web app, for URLs that must be absolute: the sitemap,
 * robots.txt, canonical links and link previews.
 *
 * `NEXT_PUBLIC_SITE_URL` wins when set (a custom domain, say). On Vercel the
 * project's production hostname is provided at build time, so a deploy needs no
 * extra configuration; anywhere else it falls back to the local dev server.
 */
function resolveSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/+$/, "");

  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercelHost) return `https://${vercelHost}`;

  return "http://localhost:3001";
}

export const SITE_URL = resolveSiteUrl();

export const SITE_NAME = "Dhaka Tesla Pool";

export const SITE_DESCRIPTION =
  "Share a seat. Split the fare. Survive Dhaka traffic. Book a shared Tesla ride in Dhaka with an upfront, per-seat fare.";

/** Pages a visitor can open without signing in, so the only ones worth indexing. */
export const PUBLIC_PATHS = ["/", "/register", "/login"] as const;

/** Signed-in screens: they hold one account's data and redirect strangers away. */
export const PRIVATE_PATHS = [
  "/dashboard",
  "/profile",
  "/rides",
  "/tesla",
  "/trips",
] as const;
