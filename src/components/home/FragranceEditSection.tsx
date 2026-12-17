"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { motion, useReducedMotion, type Variants } from "framer-motion";

const directions = [
  {
    number: "01",
    collection: "Warm & Amber",
    mood: "THE WARMER SIDE",
    description: "A deeper, enveloping direction with a quiet sense of warmth and presence.",
    image: "/images/products/amber/front.webp",
    alt: "Naseer warm amber fragrance bottle",
    theme: "amber",
  },
  {
    number: "02",
    collection: "Fresh & Aquatic",
    mood: "THE OPEN HORIZON",
    description: "An open, refreshing direction inspired by the feeling of clear air and water.",
    image: "/images/products/aquatic/front.webp",
    alt: "Naseer fresh aquatic fragrance bottle",
    theme: "aquatic",
  },
  {
    number: "03",
    collection: "Floral & Woody",
    mood: "THE SOFTER DEPTH",
    description: "A graceful expression where floral character meets a grounded, woody mood.",
    image: "/images/products/floral-woody/front.webp",
    alt: "Naseer floral and woody fragrance bottle",
    theme: "floral",
  },
];

const headingVariants: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0 },
};

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 34 },
  visible: (index: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: index * 0.13, duration: 0.72, ease: [0.22, 1, 0.36, 1] },
  }),
};

export default function FragranceEditSection() {
  const reduceMotion = Boolean(useReducedMotion());

  return (
    <section className="naseer-fragrance-edit" aria-labelledby="fragrance-edit-title">
      <div className="naseer-fragrance-edit__top-rule" aria-hidden="true">
        <span />
        <span>THE ART OF FRAGRANCE</span>
        <span />
      </div>

      <div className="container-shell">
        <motion.header
          className="naseer-fragrance-edit__header"
          initial={reduceMotion ? false : "hidden"}
          whileInView="visible"
          viewport={{ once: true, amount: 0.35 }}
          variants={headingVariants}
          transition={reduceMotion ? { duration: 0 } : { duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="naseer-fragrance-edit__heading">
            <span className="naseer-fragrance-edit__eyebrow">
              <i aria-hidden="true" />
              THE NASEER FRAGRANCE EDIT
            </span>
            <h2 id="fragrance-edit-title">
              An introduction to
              <em> the world of scent.</em>
            </h2>
          </div>
          <div className="naseer-fragrance-edit__intro-copy">
            <span className="naseer-fragrance-edit__intro-number">N° 01 — 03</span>
            <p>
              Every fragrance begins with a feeling. Explore three distinct
              directions and discover the expression that feels closest to you.
            </p>
          </div>
        </motion.header>

        <div className="naseer-fragrance-edit__grid">
          {directions.map((direction, index) => (
            <motion.article
              key={direction.theme}
              className={`naseer-fragrance-card naseer-fragrance-card--${direction.theme}`}
              custom={index}
              initial={reduceMotion ? false : "hidden"}
              whileInView="visible"
              viewport={{ once: true, amount: 0.18 }}
              variants={cardVariants}
              whileHover={reduceMotion ? undefined : {
                y: -10,
                rotateX: 1.1,
                rotateY: index === 1 ? -0.65 : 0.65,
                transition: { duration: 0.42, ease: [0.22, 1, 0.36, 1] },
              }}
              whileTap={reduceMotion ? undefined : { scale: 0.995 }}
            >
              <Link
                href="/collection"
                className="naseer-fragrance-card__link"
                aria-label={`Explore the ${direction.collection} collection`}
              >
                <div className="naseer-fragrance-card__visual">
                  <Image
                    src={direction.image}
                    alt={direction.alt}
                    fill
                    sizes="(max-width: 680px) 88vw, (max-width: 1080px) 46vw, 30vw"
                    className="naseer-fragrance-card__photo"
                  />
                  <span className="naseer-fragrance-card__light-sweep" aria-hidden="true" />
                  <span className="naseer-fragrance-card__wash" aria-hidden="true" />
                  <span className="naseer-fragrance-card__index">{direction.number}</span>
                  <span className="naseer-fragrance-card__visual-label">{direction.mood}</span>
                  <span className="naseer-fragrance-card__visual-cta">
                    <ArrowUpRight size={19} strokeWidth={1.35} />
                  </span>
                </div>

                <div className="naseer-fragrance-card__body">
                  <div className="naseer-fragrance-card__title-row">
                    <span className="naseer-fragrance-card__small-index">DIRECTION {direction.number}</span>
                    <span className="naseer-fragrance-card__ornament" aria-hidden="true"><i /><i /><i /></span>
                  </div>
                  <h3>{direction.collection}</h3>
                  <p>{direction.description}</p>
                  <span className="naseer-fragrance-card__discover">
                    EXPLORE THE DIRECTION
                    <ArrowUpRight size={14} strokeWidth={1.5} />
                  </span>
                </div>
              </Link>
            </motion.article>
          ))}
        </div>

        <motion.div
          className="naseer-fragrance-edit__foot"
          initial={reduceMotion ? false : { opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.5 }}
          transition={reduceMotion ? { duration: 0 } : { duration: 0.65, delay: 0.18 }}
        >
          <span className="naseer-fragrance-edit__foot-mark" aria-hidden="true">N.</span>
          <p>Find the fragrance direction that feels like your own.</p>
          <Link href="/collection">
            VIEW ALL COLLECTIONS
            <ArrowUpRight size={15} strokeWidth={1.5} />
          </Link>
        </motion.div>
      </div>
    </section>
  );
}
