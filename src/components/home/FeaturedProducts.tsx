"use client";

import { useMemo, useState, type CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type Variants,
} from "framer-motion";
import {
  ArrowUpRight,
  Droplets,
  Flame,
  Flower2,
  Sparkles,
} from "lucide-react";

import AddToCartButton from "@/components/cart/AddToCartButton";
import { products } from "@/data/products";
import type { CollectionName, FragranceMood } from "@/data/products";

type FilterValue = "ALL" | CollectionName;

const categories: {
  label: string;
  value: FilterValue;
  icon?: typeof Flame;
}[] = [
  { label: "All", value: "ALL" },
  { label: "Amber", value: "Warm & Amber", icon: Flame },
  { label: "Aquatic", value: "Fresh & Aquatic", icon: Droplets },
  { label: "Floral", value: "Floral & Woody", icon: Flower2 },
];

const moodColors: Record<FragranceMood, string> = {
  amber: "#c58a48",
  aquatic: "#59b9cf",
  "floral-woody": "#d27d9d",
};

const moodCopy: Record<FragranceMood, string> = {
  amber: "A warm, enveloping direction with a quietly confident presence.",
  aquatic: "A clear, cool direction shaped around freshness and open space.",
  "floral-woody": "A softer, more expressive direction with a grounded character.",
};

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 34, scale: 0.975 },
  visible: (index: number) => ({
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      delay: index * 0.11,
      duration: 0.72,
      ease: [0.22, 1, 0.36, 1],
    },
  }),
  exit: {
    opacity: 0,
    y: 18,
    scale: 0.97,
    transition: { duration: 0.22, ease: "easeInOut" },
  },
};

export default function FeaturedProducts() {
  const [activeCategory, setActiveCategory] = useState<FilterValue>("ALL");
  const [failedImages, setFailedImages] = useState<string[]>([]);
  const reduceMotion = Boolean(useReducedMotion());

  const filteredProducts = useMemo(
    () =>
      activeCategory === "ALL"
        ? products
        : products.filter((product) => product.collection === activeCategory),
    [activeCategory],
  );

  const sectionStyle = {
    "--glass-active-accent":
      activeCategory === "ALL"
        ? "#c6a36f"
        : moodColors[
            products.find((product) => product.collection === activeCategory)?.mood ??
              "amber"
          ],
  } as CSSProperties;

  return (
    <section
      id="collection"
      className="glass-products"
      aria-labelledby="glass-products-heading"
      style={sectionStyle}
    >
      <div className="glass-products__ambient glass-products__ambient--one" aria-hidden="true" />
      <div className="glass-products__ambient glass-products__ambient--two" aria-hidden="true" />
      <div className="glass-products__grid-lines" aria-hidden="true" />

      <div className="container-shell glass-products__container">
        <motion.header
          className="glass-products__header"
          initial={reduceMotion ? false : { opacity: 0, y: 26 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.32 }}
          transition={reduceMotion ? { duration: 0 } : { duration: 0.78, ease: [0.22, 1, 0.36, 1] }}
        >
          <span className="glass-products__eyebrow">
            <i aria-hidden="true" />
            <Sparkles size={12} strokeWidth={1.5} />
            THE NASEER COLLECTION
            <i aria-hidden="true" />
          </span>

          <h2 id="glass-products-heading">
            Shop by <em>Fragrance</em>
          </h2>
          <p>Find the scent that matches your mood and style.</p>
        </motion.header>

        <div className="glass-products__toolbar">
          <div
            className="glass-products__filters"
            role="group"
            aria-label="Filter fragrances by collection"
          >
            {categories.map((category) => {
              const active = activeCategory === category.value;
              const Icon = category.icon;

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
                      layoutId="glass-products-active-filter"
                      className="glass-products__filter-pill"
                      transition={
                        reduceMotion
                          ? { duration: 0 }
                          : { type: "spring", stiffness: 360, damping: 30 }
                      }
                    />
                  )}
                  {Icon && <Icon size={13} strokeWidth={1.7} />}
                  <span>{category.label}</span>
                </button>
              );
            })}
          </div>

          <motion.span
            className="glass-products__count"
            key={filteredProducts.length}
            initial={reduceMotion ? false : { opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.24 }}
            aria-live="polite"
          >
            <strong>{String(filteredProducts.length).padStart(2, "0")}</strong>
            <span>FRAGRANCES</span>
          </motion.span>
        </div>

        <motion.div
          className="glass-products__grid"
          layout={!reduceMotion}
          transition={
            reduceMotion
              ? { duration: 0 }
              : { layout: { duration: 0.48, ease: [0.22, 1, 0.36, 1] } }
          }
          aria-live="polite"
        >
          <AnimatePresence mode="popLayout" initial={false}>
            {filteredProducts.map((product, index) => {
              const front =
                product.images.find((image) => image.view === "front") ??
                product.images[0];
              const angle =
                product.images.find((image) => image.view === "angle-45") ??
                front;
              const failed = failedImages.includes(product.slug);
              const accent = moodColors[product.mood];

              return (
                <motion.article
                  key={product.slug}
                  layout={!reduceMotion}
                  custom={index}
                  className={"glass-product-card glass-product-card--" + product.mood}
                  style={{ "--glass-card-accent": accent } as CSSProperties}
                  variants={cardVariants}
                  initial={reduceMotion ? false : "hidden"}
                  whileInView="visible"
                  viewport={{ once: true, amount: 0.12 }}
                  exit={reduceMotion ? undefined : "exit"}
                  whileHover={
                    reduceMotion
                      ? undefined
                      : {
                          y: -10,
                          rotateX: 1.05,
                          rotateY: index === 1 ? -0.8 : 0.8,
                          transition: {
                            duration: 0.38,
                            ease: [0.22, 1, 0.36, 1],
                          },
                        }
                  }
                  whileTap={reduceMotion ? undefined : { scale: 0.994 }}
                >
                  <div className="glass-product-card__visual">
                    <span className="glass-product-card__aura" aria-hidden="true" />
                    <span className="glass-product-card__aura glass-product-card__aura--secondary" aria-hidden="true" />
                    <span className="glass-product-card__orbit glass-product-card__orbit--one" aria-hidden="true" />
                    <span className="glass-product-card__orbit glass-product-card__orbit--two" aria-hidden="true" />
                    <span className="glass-product-card__light-sweep" aria-hidden="true" />

                    <span className="glass-product-card__index">
                      N° {product.number}
                    </span>
                    <span className="glass-product-card__mood">
                      <i aria-hidden="true" />
                      {product.collection}
                    </span>

                    <Link
                      href={"/products/" + product.slug}
                      className="glass-product-card__image-link"
                      aria-label={"View " + product.name}
                    >
                      {!failed && front ? (
                        <div className="glass-product-card__image-stage">
                          <Image
                            src={front.src}
                            alt={front.alt}
                            fill
                            sizes="(max-width: 680px) 88vw, (max-width: 980px) 44vw, 380px"
                            className="glass-product-card__image glass-product-card__image--front"
                            onError={() =>
                              setFailedImages((current) =>
                                current.includes(product.slug)
                                  ? current
                                  : [...current, product.slug],
                              )
                            }
                          />
                          {angle && angle.src !== front.src && (
                            <Image
                              src={angle.src}
                              alt=""
                              fill
                              sizes="(max-width: 680px) 88vw, (max-width: 980px) 44vw, 380px"
                              className="glass-product-card__image glass-product-card__image--angle"
                            />
                          )}
                        </div>
                      ) : (
                        <span className="glass-product-card__fallback">
                          NASEER
                          <small>PERFUMES</small>
                        </span>
                      )}
                    </Link>

                    <span className="glass-product-card__visual-footer">
                      <span>SCENT ARCHIVE</span>
                      <span className="glass-product-card__visual-line" />
                      <span>0{index + 1} / 03</span>
                    </span>
                  </div>

                  <div className="glass-product-card__details">
                    <div className="glass-product-card__collection">
                      <span>{product.collection.toUpperCase()}</span>
                      <span className="glass-product-card__collection-dot" />
                    </div>

                    <div className="glass-product-card__title-row">
                      <h3>{product.name}</h3>
                      <span className="glass-product-card__number">{product.number}</span>
                    </div>

                    <p>{moodCopy[product.mood]}</p>

                    <div className="glass-product-card__actions">
                      <AddToCartButton product={product} />
                      <Link
                        href={"/products/" + product.slug}
                        className="glass-product-card__details-link"
                        aria-label={"View details for " + product.name}
                      >
                        DETAILS
                        <ArrowUpRight size={15} strokeWidth={1.6} />
                      </Link>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </motion.div>

        <motion.footer
          className="glass-products__footer"
          initial={reduceMotion ? false : { opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={reduceMotion ? { duration: 0 } : { duration: 0.6, delay: 0.12 }}
        >
          <span className="glass-products__footer-mark">N.</span>
          <span className="glass-products__footer-copy">
            <strong>Find your signature.</strong>
            <small>THREE DIRECTIONS · ONE PERSONAL EXPRESSION</small>
          </span>
          <Link href="/collection">
            EXPLORE ALL
            <ArrowUpRight size={15} strokeWidth={1.6} />
          </Link>
        </motion.footer>
      </div>
    </section>
  );
}
