import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Customer policies",
  robots: { index: false, follow: false },
};

export default function PolicyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
