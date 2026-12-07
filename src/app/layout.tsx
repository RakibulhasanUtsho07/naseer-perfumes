
import type { Metadata } from "next";

import "./globals.css";

import { CartProvider } from "@/components/cart/CartProvider";

export const metadata: Metadata = {
  title: "Naseer Perfumes | Discover Your Signature Scent",
  description:
    "Explore the world of fragrance with Naseer Perfumes.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <CartProvider>
          {children}
        </CartProvider>
      </body>
    </html>
  );
}
