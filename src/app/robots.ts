import type { MetadataRoute } from "next";

const siteUrl = "https://naseer-perfumes.vercel.app";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin/", "/api/", "/policies/", "/journal/", "/social/", "/cart/", "/checkout/"],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
