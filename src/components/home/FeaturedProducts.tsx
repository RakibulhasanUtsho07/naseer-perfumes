"use client";

import { useMemo, useState, type CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";

import AddToCartButton from "@/components/cart/AddToCartButton";
import { getProductNotes, products } from "@/data/products";
import type { CollectionName, FragranceMood } from "@/data/products";

const categories: { label: string; value: "ALL" | CollectionName }[] = [
  { label: "ALL FRAGRANCES", value: "ALL" },
  { label: "WARM & AMBER", value: "Warm & Amber" },
  { label: "FRESH & AQUATIC", value: "Fresh & Aquatic" },
  { label: "FLORAL & WOODY", value: "Floral & Woody" },
];

const moodColors: Record<FragranceMood, string> = {
  amber: "#B8742A",
  aquatic: "#4F8F9D",
  "floral-woody": "#8C5A4A",
};
const moodTextColors: Record<FragranceMood, string> = {
  amber: "#B8742A",
  aquatic: "#4F8F9D",
  "floral-woody": "#B27E6C",
};

function formatPrice(price: number | null) {
  if (price === null) return "DETAILS SOON";
  return `From ${new Intl.NumberFormat("en-BD", {
    style: "currency",
    currency: "BDT",
    maximumFractionDigits: 0,
  }).format(price)}`;
}

export default function FeaturedProducts() {
  const [activeCategory, setActiveCategory] = useState<"ALL" | CollectionName>("ALL");
  const [failedImages, setFailedImages] = useState<string[]>([]);
  const reduceMotion = Boolean(useReducedMotion());

  const filteredProducts = useMemo(
    () => activeCategory === "ALL"
      ? products
      : products.filter((product) => product.collection === activeCategory),
    [activeCategory],
  );

  const activeMood = activeCategory === "ALL"
    ? "#C8A15A"
    : moodColors[products.find((product) => product.collection === activeCategory)?.mood ?? "amber"];

  const sectionStyle = {
    "--collection-active-tint": activeMood,
  } as CSSProperties;

  return (
    <section
      id="collection"
      className="naseer-products-section"
      aria-labelledby="collection-heading"
      style={sectionStyle}
    >
      <div className="container-shell">
        <div className="naseer-products-section__intro">
          <div>
            <span className="naseer-cinema-kicker"><span aria-hidden="true" />THE WORLD OF NASEER</span>
            <h2 id="collection-heading">Three moods.<br /><em>One signature.</em></h2>
          </div>
          <p>Discover the fragrance world that speaks your language. Three distinct directions, each with its own atmosphere and point of view.</p>
        </div>

        <div className="naseer-products-section__toolbar">
          <div className="naseer-products-section__filters" role="group" aria-label="Filter fragrances by collection">
            {categories.map((category) => (
              <button
                key={category.value}
                type="button"
                className={activeCategory === category.value ? "is-active" : ""}
                onClick={() => setActiveCategory(category.value)}
                aria-pressed={activeCategory === category.value}
              >
                {category.label}
              </button>
            ))}
          </div>
          <span className="naseer-products-section__count" aria-live="polite">
            {String(filteredProducts.length).padStart(2, "0")} / 03 FRAGRANCES
          </span>
        </div>

        <motion.div
          layout
          className="naseer-product-grid"
          aria-live="polite"
          transition={reduceMotion ? { duration: 0 } : { duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
        >
          <AnimatePresence mode="popLayout" initial={false}>
            {filteredProducts.map((product, index) => {
              const front = product.images.find((image) => image.view === "front") ?? product.images[0];
              const angle = product.images.find((image) => image.view === "angle-45") ?? front;
              const notes = getProductNotes(product).slice(0, 3);
              const displayName = /^Fragrance Concept /i.test(product.name) ? `Naseer No. ${product.number}` : product.name;
              const failed = failedImages.includes(product.slug);
              const cardColor = moodColors[product.mood];

              return (
                <motion.article
                  key={product.slug}
                  layout
                  className={`naseer-product-card naseer-product-card--${product.mood}`}
                  style={{
                    "--card-accent": cardColor,
                    "--card-accent-text": moodTextColors[product.mood],
                  } as CSSProperties}
                  initial={reduceMotion ? false : { opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, y: 12 }}
                  transition={{ duration: reduceMotion ? 0 : 0.42, delay: reduceMotion ? 0 : index * 0.045 }}
                >
                  <Link
                    href={`/products/${product.slug}`}
                    className="naseer-product-card__visual"
                    aria-label={`View ${product.name} from ${product.collection}`}
                  >
                    {!failed && front ? (
                      <>
                        <Image
                          src={front.src}
                          alt={front.alt}
                          fill
                          sizes="(max-width: 760px) 88vw, (max-width: 1080px) 44vw, 30vw"
                          className="naseer-product-card__image naseer-product-card__image--front"
                          onError={() => setFailedImages((current) => current.includes(product.slug) ? current : [...current, product.slug])}
                        />
                        {angle && (
                          <Image
                            src={angle.src}
                            alt=""
                            fill
                            sizes="(max-width: 760px) 88vw, (max-width: 1080px) 44vw, 30vw"
                            className="naseer-product-card__image naseer-product-card__image--angle"
                          />
                        )}
                      </>
                    ) : (
                      <span className="naseer-product-card__fallback">NASEER<small>PERFUMES</small></span>
                    )}
                    <span className="naseer-product-card__number">CONCEPT {product.number}</span>
                    {product.badge && <span className="naseer-product-card__badge">{product.badge}</span>}
                    <span className="naseer-product-card__view">DISCOVER THE FRAGRANCE <ArrowUpRight size={15} /></span>
                  </Link>

                  <div className="naseer-product-card__details">
                    <div className="naseer-product-card__collection">{product.collection.toUpperCase()}</div>
                    <div className="naseer-product-card__title-row">
                      <h3><Link href={`/products/${product.slug}`}>{displayName}</Link></h3>
                      <span>{formatPrice(product.sizes[0]?.price ?? null)}</span>
                    </div>
                    <p className="naseer-product-card__tagline">
                      {product.tagline === "[FILL]" ? `A ${product.collection.toLowerCase()} fragrance direction.` : product.tagline}
                    </p>
                    {notes.length > 0 && (
                      <div className="naseer-product-card__notes" aria-label="Key fragrance notes">
                        {notes.map((note) => <span key={note}>{note}</span>)}
                      </div>
                    )}
                    <div className="naseer-product-card__actions">
                      <AddToCartButton product={product} />
                      <Link href={`/products/${product.slug}`} aria-label={`View details for ${product.name}`}>
                        DETAILS <ArrowUpRight size={14} />
                      </Link>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </motion.div>

        <div className="naseer-products-section__signature">
          <span>FIND THE SCENT THAT FEELS LIKE YOU</span>
          <span aria-hidden="true">N.</span>
          <span>NASEER PERFUMES · EST. 2026</span>
        </div>
      </div>
    </section>
  );
}
