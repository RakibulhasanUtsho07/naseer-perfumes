import type { Metadata } from "next";
import { Cormorant_Garamond, Jost } from "next/font/google";

import "./globals.css";

import { CartProvider } from "@/components/cart/CartProvider";

const displayFont = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-display",
  display: "swap",
});

const bodyFont = Jost({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://naseer-perfumes.vercel.app"),
  title: {
    default: "Naseer Perfumes | A Personal Fragrance",
    template: "%s | Naseer Perfumes",
  },
  description:
    "Explore three fragrance concepts from Naseer Perfumes and discover a scent that reflects your personal style.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${displayFont.variable} ${bodyFont.variable}`}>
        <CartProvider>{children}</CartProvider>
      </body>
    </html>
  );
}
