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
    <section
      id="collection"
      className="featured-section naseer-collection section-padding"
      aria-labelledby="collection-heading"
    >
      <div className="container-shell">
        <div className="naseer-collection__intro">
          <div className="naseer-collection__heading">
            <span className="naseer-editorial-kicker">
              <span aria-hidden="true" />
              THE NASEER COLLECTION
            </span>
            <h2 id="collection-heading" className="naseer-collection__title">
              Discover your
              <br />
              signature <em>fragrance.</em>
            </h2>
          </div>

          <div className="naseer-collection__intro-aside">
            <span className="naseer-collection__aside-number">01 / 03</span>
            <p>
              Three fragrance directions. Three different moods. Find the
              character that feels most like you.
            </p>
            <span className="naseer-collection__aside-rule" />
          </div>
        </div>

        <div className="naseer-collection__filter-row">
          <div
            className="collection-filter naseer-collection__filters"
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
          <span className="naseer-collection__filter-caption">
            SELECT A FRAGRANCE FAMILY
          </span>
        </div>

        <div className="collection-results naseer-collection__results" aria-live="polite">
          <span>CURATED FOR YOUR SENSES</span>
          <span>
            {filteredProducts.length.toString().padStart(2, "0")} COLLECTIONS
          </span>
        </div>

        <motion.div layout={!reducedMotion} className="luxury-product-grid naseer-collection__grid">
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
                  className="luxury-product-card naseer-fragrance-card"
                  initial={reducedMotion ? false : { opacity: 0, y: 22 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reducedMotion ? undefined : { opacity: 0, y: 14 }}
                  transition={
                    reducedMotion
                      ? { duration: 0 }
                      : { duration: 0.38, delay: index * 0.06 }
                  }
                >
                  <Link
                    href={`/products/${product.slug}`}
                    className={`luxury-product-image luxury-product-image--${theme} naseer-fragrance-card__image`}
                    aria-label={`Explore ${product.name}`}
                  >
                    {!imageFailed ? (
                      <Image
                        src={imageSrc}
                        alt={`${product.name} perfume bottle`}
                        fill
                        sizes="(max-width: 620px) 100vw, (max-width: 980px) 50vw, 33vw"
                        onError={() => handleImageError(product.slug)}
                      />
                    ) : (
                      <div className="luxury-image-placeholder">
                        <ImageIcon size={28} />
                        <span>NASEER</span>
                        <small>PERFUMES</small>
                      </div>
                    )}

                    {product.number === "01" && (
                      <span className="naseer-fragrance-card__bottle-label" aria-hidden="true">
                        <strong>NASEER</strong>
                        <small>PERFUMES</small>
                        <em>WARM & AMBER</em>
                      </span>
                    )}
                    <span className="naseer-fragrance-card__shade" aria-hidden="true" />
                    <span className="luxury-product-number">
                      N° {product.number}
                    </span>
                    <span className="luxury-product-category">
                      {product.category}
                    </span>
                    <span className="naseer-fragrance-card__image-foot">
                      <span>DISCOVER THE COLLECTION</span>
                      <span className="naseer-fragrance-card__round-arrow">
                        <ArrowUpRight size={17} />
                      </span>
                    </span>
                  </Link>

                  <div className="luxury-product-info naseer-fragrance-card__info">
                    <div className="naseer-fragrance-card__meta">
                      <span>COLLECTION {product.number}</span>
                      <span>FRAGRANCE CONCEPT</span>
                    </div>
                    <h3>
                      <Link href={`/products/${product.slug}`}>
                        {product.name}
                      </Link>
                    </h3>
                    <p className="luxury-product-description">
                      {product.description}
                    </p>
                    <div className="luxury-product-footer naseer-fragrance-card__footer">
                      <span>NASEER PERFUMES</span>
                      <Link href={`/products/${product.slug}`}>
                        EXPLORE
                        <ArrowUpRight size={13} />
                      </Link>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </motion.div>

        <div className="collection-bottom naseer-collection__bottom">
          <span>THE ART OF FINDING YOUR SIGNATURE</span>
          <span>— NASEER PERFUMES</span>
        </div>
      </div>
    </section>
  );
}
