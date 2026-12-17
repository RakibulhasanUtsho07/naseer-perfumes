"use client";

import { useMemo, useState, type CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion, type Variants } from "framer-motion";
import { ArrowUpRight, MoveRight, Sparkles } from "lucide-react";

import AddToCartButton from "@/components/cart/AddToCartButton";
import { products } from "@/data/products";
import type { CollectionName, FragranceMood } from "@/data/products";

const categories: { label: string; value: "ALL" | CollectionName }[] = [
  { label: "All fragrances", value: "ALL" },
  { label: "Warm & Amber", value: "Warm & Amber" },
  { label: "Fresh & Aquatic", value: "Fresh & Aquatic" },
  { label: "Floral & Woody", value: "Floral & Woody" },
];

const moodColors: Record<FragranceMood, string> = {
  amber: "#B98B51",
  aquatic: "#6393A0",
  "floral-woody": "#A96F69",
};

const moodCopy: Record<FragranceMood, string> = {
  amber: "A warmer expression with a rich, inviting visual character.",
  aquatic: "A fresh, open expression with a cool, clear point of view.",
  "floral-woody": "A softer expression with floral character and a grounded mood.",
};

const sectionReveal: Variants = {
  hidden: { opacity: 0, y: 28 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.78, ease: [0.22, 1, 0.36, 1] },
  },
};

const cardReveal: Variants = {
  hidden: { opacity: 0, y: 38 },
  visible: (index: number) => ({
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.72,
      delay: index * 0.11,
      ease: [0.22, 1, 0.36, 1],
    },
  }),
};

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
      <div className="naseer-products-section__ambient" aria-hidden="true">
        <span className="naseer-products-section__ambient-orbit naseer-products-section__ambient-orbit--one" />
        <span className="naseer-products-section__ambient-orbit naseer-products-section__ambient-orbit--two" />
        <span className="naseer-products-section__ambient-glow" />
      </div>

      <div className="container-shell naseer-products-section__container">
        <motion.header
          className="naseer-products-section__intro"
          initial={reduceMotion ? false : "hidden"}
          whileInView="visible"
          viewport={{ once: true, amount: 0.3 }}
          variants={sectionReveal}
        >
          <div className="naseer-products-section__intro-main">
            <span className="naseer-products-section__eyebrow">
              <i aria-hidden="true" />
              THE NASEER COLLECTION
              <span className="naseer-products-section__eyebrow-line" aria-hidden="true" />
              <span className="naseer-products-section__edition">EDITION 01 — 03</span>
            </span>
            <h2 id="collection-heading">
              Find your
              <em>signature.</em>
            </h2>
          </div>

          <div className="naseer-products-section__intro-aside">
            <span className="naseer-products-section__aside-mark" aria-hidden="true">N.</span>
            <p>
              Three fragrance directions. Three distinct moods.
              Explore the Naseer collection and discover the expression
              that feels closest to you.
            </p>
            <Link href="/collection" className="naseer-products-section__intro-link">
              EXPLORE THE COLLECTION
              <ArrowUpRight size={15} strokeWidth={1.5} />
            </Link>
          </div>
        </motion.header>

        <div className="naseer-products-section__toolbar">
          <div className="naseer-products-section__filters-wrap">
            <span className="naseer-products-section__filter-label">EXPLORE BY DIRECTION</span>
            <div className="naseer-products-section__filters" role="group" aria-label="Filter fragrances by collection">
              {categories.map((category) => {
                const active = activeCategory === category.value;
                return (
                  <button
                    key={category.value}
                    type="button"
                    className={active ? "is-active" : ""}
                    onClick={() => setActiveCategory(category.value)}
                    aria-pressed={active}
                  >
                    {active && (
                      <motion.span
                        layoutId="naseer-product-filter-pill"
                        className="naseer-products-section__filter-pill"
                        transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 360, damping: 32 }}
                      />
                    )}
                    <span className="naseer-products-section__filter-text">{category.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <motion.div
            className="naseer-products-section__count"
            key={filteredProducts.length}
            initial={reduceMotion ? false : { opacity: 0, y: 7 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.28 }}
            aria-live="polite"
          >
            <strong>{String(filteredProducts.length).padStart(2, "0")}</strong>
            <span>FRAGRANCES</span>
          </motion.div>
        </div>

        <motion.div
          layout
          className="naseer-product-grid"
          aria-live="polite"
          transition={reduceMotion ? { duration: 0 } : { duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        >
          <AnimatePresence mode="popLayout" initial={false}>
            {filteredProducts.map((product, index) => {
              const front = product.images.find((image) => image.view === "front") ?? product.images[0];
              const angle = product.images.find((image) => image.view === "angle-45") ?? front;
              const displayName = `Naseer No. ${product.number}`;
              const failed = failedImages.includes(product.slug);
              const cardColor = moodColors[product.mood];

              return (
                <motion.article
                  key={product.slug}
                  layout
                  custom={index}
                  className={`naseer-product-card naseer-product-card--${product.mood}`}
                  style={{ "--card-accent": cardColor } as CSSProperties}
                  variants={cardReveal}
                  initial={reduceMotion ? false : "hidden"}
                  whileInView="visible"
                  viewport={{ once: true, amount: 0.16 }}
                  exit={reduceMotion ? undefined : { opacity: 0, y: 18, scale: 0.98 }}
                  whileHover={reduceMotion ? undefined : { y: -8, transition: { duration: 0.38, ease: [0.22, 1, 0.36, 1] } }}
                >
                  <Link
                    href={`/products/${product.slug}`}
                    className="naseer-product-card__visual"
                    aria-label={`View ${product.name} from ${product.collection}`}
                  >
                    <span className="naseer-product-card__visual-glow" aria-hidden="true" />
                    <span className="naseer-product-card__number">
                      <i aria-hidden="true" />
                      NO. {product.number}
                    </span>
                    <span className="naseer-product-card__visual-index" aria-hidden="true">
                      0{index + 1}<span> / 03</span>
                    </span>

                    {!failed && front ? (
                      <div className="naseer-product-card__image-stage">
                        <Image
                          src={front.src}
                          alt={front.alt}
                          fill
                          sizes="(max-width: 640px) 88vw, (max-width: 980px) 44vw, 30vw"
                          className="naseer-product-card__image naseer-product-card__image--front"
                          onError={() => setFailedImages((current) => current.includes(product.slug) ? current : [...current, product.slug])}
                        />
                        {angle && angle.src !== front.src && (
                          <Image
                            src={angle.src}
                            alt=""
                            fill
                            sizes="(max-width: 640px) 88vw, (max-width: 980px) 44vw, 30vw"
                            className="naseer-product-card__image naseer-product-card__image--angle"
                          />
                        )}
                      </div>
                    ) : (
                      <span className="naseer-product-card__fallback">NASEER<small>PERFUMES</small></span>
                    )}

                    <span className="naseer-product-card__stage-caption">
                      <span>{product.collection.toUpperCase()}</span>
                      <span className="naseer-product-card__stage-caption-line" />
                      <span>FRAGRANCE DIRECTION</span>
                    </span>
                    <span className="naseer-product-card__view">
                      <span>DISCOVER THIS SCENT</span>
                      <i><ArrowUpRight size={17} strokeWidth={1.5} /></i>
                    </span>
                  </Link>

                  <div className="naseer-product-card__details">
                    <div className="naseer-product-card__meta">
                      <span>{product.collection.toUpperCase()}</span>
                      <span>CONCEPT {product.number}</span>
                    </div>
                    <div className="naseer-product-card__title-row">
                      <h3><Link href={`/products/${product.slug}`}>{displayName}</Link></h3>
                      <span className="naseer-product-card__availability">DETAILS<br />SOON</span>
                    </div>
                    <p className="naseer-product-card__tagline">{moodCopy[product.mood]}</p>

                    <div className="naseer-product-card__actions">
                      <AddToCartButton product={product} />
                      <Link
                        href={`/products/${product.slug}`}
                        className="naseer-product-card__details-link"
                        aria-label={`View details for ${product.name}`}
                      >
                        VIEW DETAILS
                        <ArrowUpRight size={15} strokeWidth={1.5} />
                      </Link>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </motion.div>

        <motion.footer
          className="naseer-products-section__signature"
          initial={reduceMotion ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.5 }}
          transition={reduceMotion ? { duration: 0 } : { duration: 0.65, delay: 0.18 }}
        >
          <span className="naseer-products-section__signature-mark">N.</span>
          <span className="naseer-products-section__signature-copy">
            <strong>Every scent leaves a story.</strong>
            <small>DISCOVER THE WORLD OF NASEER</small>
          </span>
          <Link href="/collection">
            VIEW ALL FRAGRANCES
            <MoveRight size={16} strokeWidth={1.5} />
          </Link>
        </motion.footer>

        <div className="naseer-products-section__bottom-note" aria-hidden="true">
          <Sparkles size={13} strokeWidth={1.3} />
          <span>CRAFTED TO BE REMEMBERED</span>
          <i />
          <span>NASEER PERFUMES</span>
        </div>
      </div>
    </section>
  );
}
