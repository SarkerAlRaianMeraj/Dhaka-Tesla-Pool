import type { Metadata } from "next";

// The page is a client component, so its search title and canonical live here.
export const metadata: Metadata = {
  title: "Create an account — Dhaka Tesla Pool",
  description:
    "Join Dhaka Tesla Pool as a passenger or a driver: share a seat, split the fare, and get across Dhaka together.",
  alternates: { canonical: "/register" },
};

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
  return children;
}
