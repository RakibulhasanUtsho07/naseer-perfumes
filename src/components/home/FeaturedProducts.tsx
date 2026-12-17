"use client";

import { useMemo, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion, useScroll, type Variants } from "framer-motion";
import { ArrowUpRight, MoveRight, Sparkles } from "lucide-react";

import AddToCartButton from "@/components/cart/AddToCartButton";
import { products } from "@/data/products";
import type { CollectionName, FragranceMood } from "@/data/products";

type FilterValue = "ALL" | CollectionName;

const categories: { label: string; value: FilterValue }[] = [
  { label: "All fragrances", value: "ALL" },
  { label: "Warm & Amber", value: "Warm & Amber" },
  { label: "Fresh & Aquatic", value: "Fresh & Aquatic" },
  { label: "Floral & Woody", value: "Floral & Woody" },
];

const moodColors: Record<FragranceMood, string> = {
  amber: "#A97845",
  aquatic: "#6F929A",
  "floral-woody": "#9A6D70",
};

const moodCopy: Record<FragranceMood, string> = {
  amber: "A warm, enveloping direction with a quietly confident presence.",
  aquatic: "A clear, cool direction shaped around freshness and open space.",
  "floral-woody": "A softer, more expressive direction with a grounded character.",
};

const sectionReveal: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.78, ease: [0.22, 1, 0.36, 1] },
  },
};

const cardReveal: Variants = {
  hidden: { opacity: 0, y: 34 },
  visible: (index: number) => ({
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.72,
      delay: index * 0.09,
      ease: [0.22, 1, 0.36, 1],
    },
  }),
};

export default function FeaturedProducts() {
  const [activeCategory, setActiveCategory] = useState<FilterValue>("ALL");
  const [failedImages, setFailedImages] = useState<string[]>([]);
  const reduceMotion = Boolean(useReducedMotion());
  const sectionRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start end", "end start"],
  });

  const filteredProducts = useMemo(
    () =>
      activeCategory === "ALL"
        ? products
        : products.filter((product) => product.collection === activeCategory),
    [activeCategory],
  );

  const activeProduct = products.find((product) => product.collection === activeCategory);
  const activeTint = activeProduct ? moodColors[activeProduct.mood] : "#A97845";

  const sectionStyle = {
    "--atelier-active-tint": activeTint,
  } as CSSProperties;

  return (
    <section
      id="collection"
      ref={sectionRef}
      className="atelier-products"
      aria-labelledby="atelier-products-heading"
      style={sectionStyle}
    >
      <motion.div className="atelier-products__progress" style={{ scaleX: scrollYProgress }} aria-hidden="true" />
      <div className="atelier-products__texture" aria-hidden="true" />
      <div className="container-shell atelier-products__container">
        <motion.header
          className="atelier-products__header"
          initial={reduceMotion ? false : "hidden"}
          whileInView="visible"
          viewport={{ once: true, amount: 0.28 }}
          variants={sectionReveal}
        >
          <div className="atelier-products__topline">
            <span className="atelier-products__eyebrow">
              <i aria-hidden="true" />
              NASEER / FRAGRANCE ATELIER
            </span>
            <span className="atelier-products__edition">THE COLLECTION · 01—03</span>
          </div>

          <div className="atelier-products__intro">
            <div className="atelier-products__headline-wrap">
              <span className="atelier-products__chapter">A STUDY IN SCENT</span>
              <h2 id="atelier-products-heading">
                More than a fragrance.
                <em>A signature.</em>
              </h2>
            </div>

            <div className="atelier-products__intro-aside">
              <span className="atelier-products__monogram" aria-hidden="true">N.</span>
              <p>
                Three distinct fragrance directions, each with its own atmosphere.
                Explore the collection and find the expression that feels like yours.
              </p>
              <Link href="/collection" className="atelier-products__text-link">
                EXPLORE THE FULL COLLECTION
                <ArrowUpRight size={15} strokeWidth={1.6} />
              </Link>
            </div>
          </div>
        </motion.header>

        <div className="atelier-products__toolbar">
          <div className="atelier-products__filter-block">
            <span className="atelier-products__filter-label">SELECT A DIRECTION</span>
            <div
              className="atelier-products__filters"
              role="group"
              aria-label="Filter fragrances by collection"
            >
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
                        layoutId="atelier-active-filter"
                        className="atelier-products__filter-pill"
                        transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 340, damping: 31 }}
                      />
                    )}
                    <span>{category.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <motion.div
            className="atelier-products__result-count"
            key={filteredProducts.length}
            initial={reduceMotion ? false : { opacity: 0, y: 7 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.25 }}
            aria-live="polite"
          >
            <strong>{String(filteredProducts.length).padStart(2, "0")}</strong>
            <span>SCENT DIRECTIONS</span>
          </motion.div>
        </div>

        <motion.div
          layout={!reduceMotion}
          className={"atelier-products__grid" + (filteredProducts.length === 1 ? " is-solo" : "")}
          aria-live="polite"
          transition={reduceMotion ? { duration: 0 } : { duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        >
          <AnimatePresence mode="popLayout" initial={false}>
            {filteredProducts.map((product, index) => {
              const front = product.images.find((image) => image.view === "front") ?? product.images[0];
              const angle = product.images.find((image) => image.view === "angle-45") ?? front;
              const failed = failedImages.includes(product.slug);
              const layoutClass =
                filteredProducts.length === 1
                  ? "atelier-product--solo"
                  : index === 0
                    ? "atelier-product--lead"
                    : "atelier-product--support";

              return (
                <motion.article
                  key={product.slug}
                  layout={!reduceMotion}
                  custom={index}
                  className={"atelier-product " + layoutClass + " atelier-product--" + product.mood}
                  style={{ "--atelier-card-accent": moodColors[product.mood] } as CSSProperties}
                  variants={cardReveal}
                  initial={reduceMotion ? false : "hidden"}
                  whileInView="visible"
                  viewport={{ once: true, amount: 0.13 }}
                  exit={reduceMotion ? undefined : { opacity: 0, y: 16, scale: 0.985 }}
                  whileHover={reduceMotion ? undefined : { y: -8, rotateX: 0.7, rotateY: -0.45, transition: { duration: 0.38, ease: [0.22, 1, 0.36, 1] } }}
                  whileTap={reduceMotion ? undefined : { scale: 0.995 }}
                >
                  <Link
                    href={"/products/" + product.slug}
                    className={"atelier-product__visual atelier-product__visual--" + product.mood}
                    aria-label={"Discover " + product.name + " from " + product.collection}
                  >
                    <span className="atelier-product__visual-glow" aria-hidden="true" />
                    <span className="atelier-product__light-sweep" aria-hidden="true" />
                    <span className="atelier-product__orbit atelier-product__orbit--outer" aria-hidden="true" />
                    <span className="atelier-product__orbit atelier-product__orbit--inner" aria-hidden="true" />
                    <span className="atelier-product__visual-index">
                      N° <strong>{product.number}</strong>
                    </span>
                    <span className="atelier-product__vertical-label" aria-hidden="true">
                      NASEER PERFUMES · SCENT ARCHIVE
                    </span>

                    {!failed && front ? (
                      <div className="atelier-product__image-stage">
                        <Image
                          src={front.src}
                          alt={front.alt}
                          fill
                          sizes="(max-width: 700px) 90vw, (max-width: 980px) 48vw, (max-width: 1280px) 42vw, 560px"
                          className="atelier-product__image atelier-product__image--front"
                          onError={() =>
                            setFailedImages((current) =>
                              current.includes(product.slug) ? current : [...current, product.slug],
                            )
                          }
                        />
                        {angle && angle.src !== front.src && (
                          <Image
                            src={angle.src}
                            alt=""
                            fill
                            sizes="(max-width: 700px) 90vw, (max-width: 980px) 48vw, (max-width: 1280px) 42vw, 560px"
                            className="atelier-product__image atelier-product__image--angle"
                          />
                        )}
                      </div>
                    ) : (
                      <span className="atelier-product__fallback">
                        NASEER
                        <small>PERFUMES</small>
                      </span>
                    )}

                    <span className="atelier-product__visual-caption">
                      <span>{product.collection.toUpperCase()}</span>
                      <i aria-hidden="true" />
                      <span>FRAGRANCE DIRECTION</span>
                    </span>
                    <span className="atelier-product__discover" aria-hidden="true">
                      DISCOVER THE SCENT
                      <span><ArrowUpRight size={17} strokeWidth={1.5} /></span>
                    </span>
                  </Link>

                  <div className="atelier-product__details">
                    <div className="atelier-product__meta">
                      <span>COLLECTION {product.number}</span>
                      <span>THE NASEER ARCHIVE</span>
                    </div>

                    <div className="atelier-product__title-row">
                      <h3>
                        <Link href={"/products/" + product.slug}>Naseer No. {product.number}</Link>
                      </h3>
                      <span className="atelier-product__collection-mark">{product.number}</span>
                    </div>

                    <p className="atelier-product__description">{moodCopy[product.mood]}</p>

                    <div className="atelier-product__actions">
                      <AddToCartButton product={product} />
                      <Link
                        href={"/products/" + product.slug}
                        className="atelier-product__details-link"
                        aria-label={"View details for " + product.name}
                      >
                        VIEW DETAILS
                        <ArrowUpRight size={14} strokeWidth={1.5} />
                      </Link>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </motion.div>

        <motion.footer
          className="atelier-products__footer"
          initial={reduceMotion ? false : { opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.45 }}
          transition={reduceMotion ? { duration: 0 } : { duration: 0.62, delay: 0.12 }}
        >
          <span className="atelier-products__footer-monogram">N.</span>
          <span className="atelier-products__footer-copy">
            <strong>A scent becomes a memory.</strong>
            <small>THE ART OF PERSONAL FRAGRANCE</small>
          </span>
          <Link href="/collection">
            VIEW ALL DIRECTIONS
            <MoveRight size={16} strokeWidth={1.5} />
          </Link>
        </motion.footer>

        <div className="atelier-products__bottom-note" aria-hidden="true">
          <Sparkles size={13} strokeWidth={1.3} />
          <span>AN EXPRESSION OF YOU</span>
          <i />
          <span>NASEER PERFUMES · DHAKA</span>
        </div>
      </div>
    </section>
  );
}
