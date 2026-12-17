import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { Chrome } from "@/components/Layout/chrome";
import { AuthProvider } from "@/lib/auth-context";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";

/**
 * Figtree for interface text, Outfit for headings and figures.
 *
 * These are `local`, not `next/font/google`, on purpose. A Google font would be
 * downloaded during `next build`, and the container build has to work with no
 * network - a build-time fetch is exactly the dependency that used to break it.
 * The `.woff2` files are committed under `public/fonts/` and are *variable*
 * (Figtree 300-900, Outfit 100-900), so the dashboard's `650` and `750` weights
 * render as real weights instead of being synthesised by the browser from 600
 * and 700.
 *
 * `next/font/local` hashes the files and self-hosts them from the build output,
 * so nothing here is served out of `public/` at runtime.
 */
const figtree = localFont({
  src: "../public/fonts/figtree-latin-var.woff2",
  variable: "--font-figtree",
  display: "swap",
  weight: "300 900",
});

const outfit = localFont({
  src: "../public/fonts/outfit-latin-var.woff2",
  variable: "--font-outfit",
  display: "swap",
  weight: "100 900",
});

/*
 * Hind Siliguri, Bengali subset only: the landing's Bangla line, and the fallback
 * that draws ৳ (U+09F3), which Figtree and Outfit do not have. Latin text never
 * reaches it, so the Latin subset is not shipped. Local for the same reason as
 * the two above.
 */
const hindSiliguri = localFont({
  src: [
    { path: "../public/fonts/hind-siliguri-bengali-500.woff2", weight: "500" },
    { path: "../public/fonts/hind-siliguri-bengali-600.woff2", weight: "600" },
  ],
  variable: "--font-hind-siliguri",
  display: "swap",
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  // Absolute base for the canonical link, the sitemap and link-preview images.
  metadataBase: new URL(SITE_URL),
  title: SITE_NAME,
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    "Dhaka Tesla Pool",
    "Dhaka ride sharing",
    "ride pooling Dhaka",
    "shared ride Bangladesh",
    "Tesla ride Dhaka",
    "split fare",
  ],
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    locale: "en_BD",
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
  },
  // Google Search Console's ownership check. Set GOOGLE_SITE_VERIFICATION on the
  // host and redeploy; with it unset no tag is rendered.
  verification: process.env.GOOGLE_SITE_VERIFICATION
    ? { google: process.env.GOOGLE_SITE_VERIFICATION }
    : undefined,
};

/**
 * The root layout owns the shell every screen inherits: the chrome, and the auth
 * provider.
 *
 * `Chrome` renders the navbar and footer for every route except `/dashboard`,
 * `/login` and `/register`, which each supply their own focused layout, so the rule
 * about which pages get the standard chrome lives in one component instead of in
 * this layout.
 *
 * `data-theme` selects the Kinetic daisyUI theme declared in `globals.css`. It has to
 * be named explicitly: the theme plugin's own default is emitted at `:where(:root)`,
 * which any `data-theme` attribute outranks.
 *
 * `flex min-h-full flex-col` on body plus `flex-1` on each page's Layout keeps
 * the footer pinned to the bottom on a short page instead of letting it ride up
 * next to the content.
 */
const RootLayout = ({ children }: LayoutProps<"/">) => (
  <html
    lang="en"
    data-theme="kinetic"
    className={`${figtree.variable} ${outfit.variable} ${hindSiliguri.variable} h-full antialiased`}
  >
    <body className="flex min-h-full flex-col bg-base-200 text-base-content">
      <AuthProvider>
        <Chrome>{children}</Chrome>
      </AuthProvider>
    </body>
  </html>
);

export default RootLayout;