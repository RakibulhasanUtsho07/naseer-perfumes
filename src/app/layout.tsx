import type { Metadata } from "next";
import { Cormorant_Garamond, Great_Vibes, Jost, Playfair_Display, Poppins, Syne } from "next/font/google";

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

const auraUiFont = Poppins({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-aura-ui",
  display: "swap",
});

const auraHeadlineFont = Playfair_Display({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-aura-display",
  display: "swap",
});

const auraScriptFont = Great_Vibes({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-aura-script",
  display: "swap",
});

const auraLogoFont = Syne({
  subsets: ["latin"],
  weight: ["700"],
  variable: "--font-aura-logo",
  display: "swap",
});

const siteTitle = "Naseer Perfumes | A Personal Fragrance";
const siteDescription = "Explore the fragrance concepts of Naseer Perfumes and find a scent direction that feels like you.";
const socialImage = "/images/products/amber/front.webp";

export const metadata: Metadata = {
  metadataBase: new URL("https://naseer-perfumes.vercel.app"),
  title: {
    default: siteTitle,
    template: "%s | Naseer Perfumes",
  },
  description: siteDescription,
  applicationName: "Naseer Perfumes",
  openGraph: {
    type: "website",
    siteName: "Naseer Perfumes",
    locale: "en_US",
    title: siteTitle,
    description: siteDescription,
    images: [{ url: socialImage, alt: "Naseer Perfumes fragrance concept" }],
  },
  twitter: {
    card: "summary_large_image",
    title: siteTitle,
    description: siteDescription,
    images: [socialImage],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${displayFont.variable} ${bodyFont.variable} ${auraUiFont.variable} ${auraHeadlineFont.variable} ${auraScriptFont.variable} ${auraLogoFont.variable}`}>
        <CartProvider>{children}</CartProvider>
      </body>
    </html>
  );
}
