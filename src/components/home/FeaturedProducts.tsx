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
  Droplets,
  Flame,
  Flower2,
  Heart,
  Leaf,
  Sparkles,
} from "lucide-react";

import AddToCartButton from "@/components/cart/AddToCartButton";
import { products } from "@/data/products";
import type { FragranceMood } from "@/data/products";

type FilterKey = "ALL" | "AMBER" | "AQUATIC" | "FLORAL" | "WOODY";

const categories: {
  label: string;
  value: FilterKey;
  icon?: typeof Flame;
}[] = [
  { label: "All", value: "ALL" },
  { label: "Amber", value: "AMBER", icon: Flame },
  { label: "Aquatic", value: "AQUATIC", icon: Droplets },
  { label: "Floral", value: "FLORAL", icon: Flower2 },
  { label: "Woody", value: "WOODY", icon: Leaf },
];

const moodColors: Record<FragranceMood, string> = {
  amber: "#c98b49",
  aquatic: "#55b9d3",
  "floral-woody": "#d27a9b",
};

const cardTitles: Record<FragranceMood, string> = {
  amber: "Amber",
  aquatic: "Aquatic",
  "floral-woody": "Floral & Woody",
};

const cardSubtitles: Record<FragranceMood, string> = {
  amber: "Warm · Rich · Elegant",
  aquatic: "Fresh · Clean · Energetic",
  "floral-woody": "Floral · Woody · Refined",
};

const cardReveal: Variants = {
  hidden: { opacity: 0, y: 28, scale: 0.975 },
  visible: (index: number) => ({
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      delay: index * 0.12,
      duration: 0.72,
      ease: [0.22, 1, 0.36, 1],
    },
  }),
  exit: {
    opacity: 0,
    y: 18,
    scale: 0.975,
    transition: { duration: 0.22, ease: "easeInOut" },
  },
};

export default function FeaturedProducts() {
  const [activeFilter, setActiveFilter] = useState<FilterKey>("ALL");
  const [failedImages, setFailedImages] = useState<string[]>([]);
  const [savedProducts, setSavedProducts] = useState<string[]>([]);
  const reduceMotion = Boolean(useReducedMotion());

  const filteredProducts = useMemo(() => {
    if (activeFilter === "ALL") return products;

    const moodByFilter: Record<Exclude<FilterKey, "ALL">, FragranceMood> = {
      AMBER: "amber",
      AQUATIC: "aquatic",
      FLORAL: "floral-woody",
      WOODY: "floral-woody",
    };

    return products.filter((product) => product.mood === moodByFilter[activeFilter]);
  }, [activeFilter]);

  const sectionStyle = {
    "--reference-active-accent":
      activeFilter === "ALL"
        ? "#d0ad77"
        : moodColors[
            activeFilter === "AMBER"
              ? "amber"
              : activeFilter === "AQUATIC"
                ? "aquatic"
                : "floral-woody"
          ],
  } as CSSProperties;

  function toggleSaved(slug: string) {
    setSavedProducts((current) =>
      current.includes(slug)
        ? current.filter((item) => item !== slug)
        : [...current, slug],
    );
  }

  return (
    <section
      id="collection"
      className="reference-products"
      aria-labelledby="reference-products-heading"
      style={sectionStyle}
    >
      <div className="reference-products__ambient reference-products__ambient--amber" aria-hidden="true" />
      <div className="reference-products__ambient reference-products__ambient--violet" aria-hidden="true" />
      <div className="reference-products__grain" aria-hidden="true" />

      <div className="container-shell reference-products__container">
        <motion.header
          className="reference-products__header"
          initial={reduceMotion ? false : { opacity: 0, y: 22, filter: "blur(7px)" }}
          whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          viewport={{ once: true, amount: 0.35 }}
          transition={reduceMotion ? { duration: 0 } : { duration: 0.78, ease: [0.22, 1, 0.36, 1] }}
        >
          <span className="reference-products__eyebrow">
            <i aria-hidden="true" />
            OUR COLLECTIONS
            <i aria-hidden="true" />
          </span>

          <h2 id="reference-products-heading">
            Shop by <em>Fragrance</em>
          </h2>
          <p>Find the scent that matches your mood and style.</p>
        </motion.header>

        <motion.div
          className="reference-products__filters-wrap"
          initial={reduceMotion ? false : { opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.5 }}
          transition={reduceMotion ? { duration: 0 } : { duration: 0.58, delay: 0.1 }}
        >
          <div
            className="reference-products__filters"
            role="group"
            aria-label="Filter fragrances"
          >
            {categories.map((category) => {
              const active = activeFilter === category.value;
              const Icon = category.icon;

              return (
                <button
                  key={category.value}
                  type="button"
                  className={active ? "is-active" : ""}
                  onClick={() => setActiveFilter(category.value)}
                  aria-pressed={active}
                >
                  {active && (
                    <motion.span
                      layoutId="reference-products-active-filter"
                      className="reference-products__filter-pill"
                      transition={
                        reduceMotion
                          ? { duration: 0 }
                          : { type: "spring", stiffness: 390, damping: 31 }
                      }
                    />
                  )}
                  {Icon && <Icon size={12} strokeWidth={1.75} aria-hidden="true" />}
                  <span>{category.label}</span>
                </button>
              );
            })}
          </div>
        </motion.div>

        <motion.div
          className="reference-products__grid"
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
              const saved = savedProducts.includes(product.slug);
              const accent = moodColors[product.mood];
              const title = cardTitles[product.mood];
              const priceLabel =
                product.priceBDT === null
                  ? "Price to be confirmed"
                  : "৳ " + new Intl.NumberFormat("en-BD").format(product.priceBDT);

              return (
                <motion.article
                  key={product.slug}
                  layout={!reduceMotion}
                  custom={index}
                  className={"reference-product-card reference-product-card--" + product.mood}
                  style={{ "--reference-card-accent": accent } as CSSProperties}
                  variants={cardReveal}
                  initial={reduceMotion ? false : "hidden"}
                  whileInView="visible"
                  viewport={{ once: true, amount: 0.12 }}
                  exit={reduceMotion ? undefined : "exit"}
                  whileHover={
                    reduceMotion
                      ? undefined
                      : {
                          y: -8,
                          rotateX: 1.1,
                          rotateY: index === 1 ? -0.7 : 0.7,
                          transition: {
                            duration: 0.4,
                            ease: [0.22, 1, 0.36, 1],
                          },
                        }
                  }
                  whileTap={reduceMotion ? undefined : { scale: 0.994 }}
                >
                  <div className="reference-product-card__visual">
                    <span className="reference-product-card__glow" aria-hidden="true" />
                    <span className="reference-product-card__orbit reference-product-card__orbit--outer" aria-hidden="true" />
                    <span className="reference-product-card__orbit reference-product-card__orbit--inner" aria-hidden="true" />
                    <span className="reference-product-card__light-sweep" aria-hidden="true" />

                    <Link
                      href={"/products/" + product.slug}
                      className="reference-product-card__image-link"
                      aria-label={"View " + title + " fragrance details"}
                    >
                      {!failed && front ? (
                        <div className="reference-product-card__image-stage">
                          <Image
                            src={front.src}
                            alt={front.alt}
                            fill
                            sizes="(max-width: 680px) 30vw, (max-width: 1100px) 30vw, 390px"
                            className="reference-product-card__image reference-product-card__image--front"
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
                              sizes="(max-width: 680px) 30vw, (max-width: 1100px) 30vw, 390px"
                              className="reference-product-card__image reference-product-card__image--angle"
                            />
                          )}
                        </div>
                      ) : (
                        <span className="reference-product-card__fallback">
                          NASEER
                          <small>PERFUMES</small>
                        </span>
                      )}
                    </Link>
                  </div>

                  <div className="reference-product-card__details">
                    <div className="reference-product-card__heading">
                      <h3>{title}</h3>
                      <p>{cardSubtitles[product.mood]}</p>
                    </div>

                    <div className="reference-product-card__purchase">
                      <span className="reference-product-card__price">{priceLabel}</span>
                      <div className="reference-product-card__actions">
                        <AddToCartButton product={product} iconOnly />
                        <button
                          type="button"
                          className={"reference-product-card__favorite" + (saved ? " is-saved" : "")}
                          onClick={() => toggleSaved(product.slug)}
                          aria-label={saved ? "Remove " + title + " from saved items" : "Save " + title + " for this visit"}
                          aria-pressed={saved}
                          title={saved ? "Saved for this visit" : "Save for this visit"}
                        >
                          <Heart size={13} strokeWidth={1.7} fill={saved ? "currentColor" : "none"} />
                        </button>
                      </div>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </motion.div>
      </div>
    </section>
  );
}
