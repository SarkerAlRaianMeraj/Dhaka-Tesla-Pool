import type { MetadataRoute } from "next";
import { PRIVATE_PATHS, SITE_URL } from "@/lib/site";

/**
 * Lets search engines crawl the public pages and keeps them out of the signed-in
 * screens, which only ever show a redirect to a crawler anyway. `/api/` is the
 * proxied API: nothing there is a page.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", ...PRIVATE_PATHS.map((path) => `${path}/`), ...PRIVATE_PATHS],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
