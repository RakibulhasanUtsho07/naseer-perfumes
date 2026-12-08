import type { Metadata } from "next";

export const metadata: Metadata = {
  alternates: { canonical: "/social" },
  robots: { index: false, follow: true },
};

export default function SocialLayout({ children }: { children: React.ReactNode }) {
  return children;
}
