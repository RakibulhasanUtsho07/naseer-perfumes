import type { Metadata } from "next";

export const metadata: Metadata = {
  alternates: { canonical: "/our-story" },
  robots: { index: false, follow: true },
};

export default function StoryLayout({ children }: { children: React.ReactNode }) {
  return children;
}
