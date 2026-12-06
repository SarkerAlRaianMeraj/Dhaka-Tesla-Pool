import type { Metadata } from "next";

// The page is a client component, so its search title and canonical live here.
export const metadata: Metadata = {
  title: "Sign in — Dhaka Tesla Pool",
  description: "Sign in to Dhaka Tesla Pool to request a shared Tesla ride or drive your pool.",
  alternates: { canonical: "/login" },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
