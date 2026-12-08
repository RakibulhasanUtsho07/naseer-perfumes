import type { Metadata } from "next";

import "./globals.css";

import { CartProvider } from "@/components/cart/CartProvider";

export const metadata: Metadata = {
  title: "Naseer Perfumes | A Personal Fragrance",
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
      <body>
        <CartProvider>{children}</CartProvider>
      </body>
    </html>
  );
}
