"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, ImageIcon } from "lucide-react";

import { products } from "@/data/products";

const categories = [
  { label: "All Fragrances", value: "ALL" },
  { label: "Warm & Amber", value: "WARM & AMBER" },
  { label: "Fresh & Aquatic", value: "FRESH & AQUATIC" },
  { label: "Floral & Woody", value: "FLORAL & WOODY" },
];

const imageFolders: Record<string, string> = {
  "fragrance-concept-01": "amber",
  "fragrance-concept-02": "aquatic",
  "fragrance-concept-03": "floral-woody",
};

const imageThemes: Record<string, string> = {
  "fragrance-concept-01": "amber",
  "fragrance-concept-02": "ice",
  "fragrance-concept-03": "floral",
};

export default function FeaturedProducts() {
  const [activeCategory, setActiveCategory] = useState("ALL");
  const [failedImages, setFailedImages] = useState<string[]>([]);
  const reducedMotion = Boolean(useReducedMotion());

  const filteredProducts =
    activeCategory === "ALL"
      ? products
      : products.filter((product) => product.category === activeCategory);

  function handleImageError(slug: string) {
    setFailedImages((current) =>
      current.includes(slug) ? current : [...current, slug]
    );
  }

  return (
    <section id="collection" className="featured-section section-padding">
      <div className="container-shell">
        <div
          className="collection-intro"
          aria-labelledby="collection-heading"
        >
          <div className="collection-intro-copy">
            <span className="section-kicker">The Naseer collection</span>
            <h2 id="collection-heading" className="collection-main-title">
              Discover your
              <br />
              signature <em>fragrance.</em>
            </h2>
          </div>

          <div className="collection-intro-description">
            <p>
              Three fragrance concepts, presented through warm, fresh, and
              floral-woody directions. Select a collection to explore its details.
            </p>
            <span className="collection-edition">A world of fragrance · Naseer Perfumes</span>
          </div>
        </div>

        <div
          className="collection-filter"
          role="group"
          aria-label="Filter products by fragrance category"
        >
          {categories.map((category) => {
            const active = activeCategory === category.value;

            return (
              <button
                key={category.value}
                type="button"
                className={
                  active
                    ? "collection-filter-button collection-filter-button--active"
                    : "collection-filter-button"
                }
                onClick={() => setActiveCategory(category.value)}
                aria-pressed={active}
              >
                {category.label}
              </button>
            );
          })}
        </div>

        <div className="collection-results" aria-live="polite">
          <span>Curated fragrance concepts</span>
          <span>{filteredProducts.length.toString().padStart(2, "0")} products</span>
        </div>

        <motion.div layout={!reducedMotion} className="luxury-product-grid">
          <AnimatePresence mode="popLayout">
            {filteredProducts.map((product, index) => {
              const folder = imageFolders[product.slug] ?? product.slug;
              const theme = imageThemes[product.slug] ?? "amber";
              const imageSrc = `/images/products/${folder}/front.webp`;
              const imageFailed = failedImages.includes(product.slug);

              return (
                <motion.article
                  layout={!reducedMotion}
                  key={product.slug}
                  className="luxury-product-card"
                  initial={reducedMotion ? false : { opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reducedMotion ? undefined : { opacity: 0, y: 12 }}
                  transition={reducedMotion ? { duration: 0 } : { duration: 0.32, delay: index * 0.04 }}
                >
                  <Link
                    href={`/products/${product.slug}`}
                    className={`luxury-product-image luxury-product-image--${theme}`}
                    aria-label={`View ${product.name}`}
                  >
                    {!imageFailed ? (
                      <Image
                        src={imageSrc}
                        alt={`${product.name} perfume bottle`}
                        fill
                        sizes="(max-width: 520px) 100vw, (max-width: 760px) 50vw, (max-width: 1100px) 33vw, 390px"
                        onError={() => handleImageError(product.slug)}
                      />
                    ) : (
                      <div className="luxury-image-placeholder">
                        <ImageIcon size={28} />
                        <span>NASEER</span>
                        <small>PERFUMES</small>
                        <p>Product photography coming soon</p>
                      </div>
                    )}

                    <span className="luxury-product-number">N° {product.number}</span>
                    <span className="luxury-product-category">{product.category}</span>
                    <span className="luxury-product-explore" aria-hidden="true">
                      <ArrowUpRight size={18} />
                    </span>
                  </Link>

                  <div className="luxury-product-info">
                    <div className="luxury-product-info-top">
                      <div>
                        <span className="luxury-product-index">Collection {product.number}</span>
                        <h3>
                          <Link href={`/products/${product.slug}`}>{product.name}</Link>
                        </h3>
                      </div>
                      <span className="luxury-product-price">
                        {product.price}
                      </span>
                    </div>

                    <p className="luxury-product-description">{product.description}</p>

                    <div className="luxury-product-footer">
                      <span>Naseer Perfumes</span>
                      <Link href={`/products/${product.slug}`}>
                        Explore product
                        <ArrowUpRight size={14} />
                      </Link>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </motion.div>

        <div className="collection-bottom">
          <span>Discover your personal signature</span>
          <Link href="/#collection">
            Explore the collection
            <ArrowUpRight size={15} />
          </Link>
        </div>
      </div>
    </section>
  );
}
