
"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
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
  "fragrance-concept-02": "aquatic",
  "fragrance-concept-03": "floral",
};

function formatPrice(price: number) {
  return new Intl.NumberFormat("en-BD", {
    style: "currency",
    currency: "BDT",
    maximumFractionDigits: 0,
  }).format(price);
}

export default function FeaturedProducts() {
  const [activeCategory, setActiveCategory] = useState("ALL");
  const [failedImages, setFailedImages] = useState<string[]>([]);

  const filteredProducts =
    activeCategory === "ALL"
      ? products
      : products.filter(
          (product) => product.category === activeCategory
        );

  function handleImageError(slug: string) {
    setFailedImages((current) =>
      current.includes(slug)
        ? current
        : [...current, slug]
    );
  }

  return (
    <section
      id="collection"
      className="featured-section collection-showcase section-padding"
    >
      <div className="container-shell">

        {/* Section Introduction */}
        <motion.div
          className="collection-intro"
          initial={{ opacity: 0, y: 25 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.7 }}
        >
          <div className="collection-intro-copy">
            <span className="section-kicker">
              THE NASEER COLLECTION
            </span>

            <h2 className="collection-main-title">
              Discover Your
              <br />
              Signature <em>Fragrance.</em>
            </h2>
          </div>

          <div className="collection-intro-description">
            <p>
              Every fragrance tells a different story.
              Explore our collection and discover
              a scent that expresses your identity.
            </p>

            <span className="collection-edition">
              A WORLD OF FRAGRANCE · NASEER PERFUMES
            </span>
          </div>
        </motion.div>

        {/* Category Filters */}
        <div
          className="collection-filter"
          role="group"
          aria-label="Filter products by fragrance category"
        >
          {categories.map((category) => {
            const active =
              activeCategory === category.value;

            return (
              <button
                key={category.value}
                type="button"
                className={`collection-filter-button ${
                  active
                    ? "collection-filter-button--active"
                    : ""
                }`}
                onClick={() =>
                  setActiveCategory(category.value)
                }
                aria-pressed={active}
              >
                {category.label}
              </button>
            );
          })}
        </div>

        {/* Product Count */}
        <div className="collection-results">
          <span>CURATED FRAGRANCES</span>

          <span>
            {filteredProducts.length.toString().padStart(2, "0")} PRODUCTS
          </span>
        </div>

        {/* Product Grid */}
        <motion.div
          layout
          className="luxury-product-grid"
        >
          <AnimatePresence mode="popLayout">
            {filteredProducts.map((product, index) => {
              const folder =
                imageFolders[product.slug] ?? product.slug;

              const theme =
                imageThemes[product.slug] ?? "amber";

              const imageSrc =
                `/images/products/${folder}/front.webp`;

              const imageFailed =
                failedImages.includes(product.slug);

              return (
                <motion.article
                  layout
                  key={product.slug}
                  className="luxury-product-card"
                  initial={{ opacity: 0, y: 25 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 20 }}
                  transition={{
                    duration: 0.4,
                    delay: index * 0.07,
                  }}
                  whileHover={{ y: -7 }}
                >

                  {/* Product Image */}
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
                        sizes="(max-width: 680px) 100vw, (max-width: 1000px) 50vw, 33vw"
                        onError={() =>
                          handleImageError(product.slug)
                        }
                        style={{
                          objectFit: "contain",
                        }}
                      />
                    ) : (
                      <div className="luxury-image-placeholder">
                        <ImageIcon size={28} />

                        <span>NASEER</span>
                        <small>PERFUMES</small>

                        <p>Product photography coming soon</p>
                      </div>
                    )}

                    {/* Image Overlays */}
                    <div className="luxury-product-image-overlay" />

                    <span className="luxury-product-number">
                      N° {product.number}
                    </span>

                    <span className="luxury-product-category">
                      {product.category}
                    </span>

                    <span className="luxury-product-explore">
                      <ArrowUpRight size={18} />
                    </span>
                  </Link>

                  {/* Product Information */}
                  <div className="luxury-product-info">

                    <div className="luxury-product-info-top">
                      <div>
                        <span className="luxury-product-index">
                          COLLECTION {product.number}
                        </span>

                        <h3>
                          <Link href={`/products/${product.slug}`}>
                            {product.name}
                          </Link>
                        </h3>
                      </div>

                      <span className="luxury-product-price">
                        {product.priceBDT !== null
                          ? formatPrice(product.priceBDT)
                          : product.price}
                      </span>
                    </div>

                    <p className="luxury-product-description">
                      {product.description}
                    </p>

                    <div className="luxury-product-footer">
                      <span>
                        NASEER PERFUMES
                      </span>

                      <Link
                        href={`/products/${product.slug}`}
                      >
                        EXPLORE PRODUCT
                        <ArrowUpRight size={14} />
                      </Link>
                    </div>

                  </div>

                </motion.article>
              );
            })}
          </AnimatePresence>
        </motion.div>

        {/* Collection Footer */}
        <div className="collection-bottom">
          <span>
            DISCOVER YOUR PERSONAL SIGNATURE
          </span>

          <Link href="/#collection">
            EXPLORE THE COLLECTION
            <ArrowUpRight size={15} />
          </Link>
        </div>

      </div>
    </section>
  );
}
