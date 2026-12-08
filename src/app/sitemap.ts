import type { MetadataRoute } from "next";

import { products, isProductPublishable } from "@/data/products";

const siteUrl = "https://naseer-perfumes.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: siteUrl, changeFrequency: "weekly", priority: 1 },
    { url: `${siteUrl}/collection`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${siteUrl}/find-your-scent`, changeFrequency: "monthly", priority: 0.75 },
  ];

  const publishedProducts: MetadataRoute.Sitemap = products
    .filter(isProductPublishable)
    .map((product) => ({
      url: `${siteUrl}/products/${product.slug}`,
      changeFrequency: "monthly",
      priority: 0.8,
    }));

  return [...staticRoutes, ...publishedProducts];
}
