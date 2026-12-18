"use client";

import { useState, type CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type Variants,
} from "framer-motion";
import {
  ArrowRight,
  Droplets,
  Flame,
  Flower2,
  Sparkles,
} from "lucide-react";

import type { FragranceMood } from "@/data/products";

const moods: {
  value: FragranceMood;
  label: string;
  collection: string;
  description: string;
  visualNote: string;
  image: string;
  alt: string;
  accent: string;
  icon: typeof Flame;
}[] = [
  {
    value: "amber",
    label: "Warm",
    collection: "Warm & Amber",
    description: "Drawn to warmth, depth and a softly enveloping presence? Begin with an amber-inspired direction.",
    visualNote: "GOLDEN · WARM · DEEP",
    image: "/images/products/amber/front.webp",
    alt: "Naseer warm amber fragrance bottle",
    accent: "#d69a4f",
    icon: Flame,
  },
  {
    value: "aquatic",
    label: "Fresh",
    collection: "Fresh & Aquatic",
    description: "Prefer a clear, open feeling? Explore a fresh direction shaped around cool air and water.",
    visualNote: "CLEAR · COOL · OPEN",
    image: "/images/products/aquatic/front.webp",
    alt: "Naseer fresh aquatic fragrance bottle",
    accent: "#64c5dc",
    icon: Droplets,
  },
  {
    value: "floral-woody",
    label: "Floral",
    collection: "Floral & Woody",
    description: "Looking for something expressive yet grounded? Discover a softer direction with floral character and woody depth.",
    visualNote: "SOFT · FLORAL · GROUNDED",
    image: "/images/products/floral-woody/front.webp",
    alt: "Naseer floral and woody fragrance bottle",
    accent: "#d786a4",
    icon: Flower2,
  },
];

const reveal: Variants = {
  hidden: { opacity: 0, y: 28 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.78, ease: [0.22, 1, 0.36, 1] },
  },
};

export default function InteractiveScentFinderSection() {
  const [activeMood, setActiveMood] = useState<FragranceMood>("amber");
  const reduceMotion = Boolean(useReducedMotion());
  const selectedMood = moods.find((mood) => mood.value === activeMood) ?? moods[0];
  const sectionStyle = {
    "--scent-accent": selectedMood.accent,
  } as CSSProperties;

  return (
    <section
      className="naseer-scent-discovery"
      aria-labelledby="naseer-scent-discovery-title"
      data-active-mood={activeMood}
      style={sectionStyle}
    >
      <div className="naseer-scent-discovery__ambient naseer-scent-discovery__ambient--left" aria-hidden="true" />
      <div className="naseer-scent-discovery__ambient naseer-scent-discovery__ambient--right" aria-hidden="true" />
      <div className="naseer-scent-discovery__stars" aria-hidden="true" />

      <div className="container-shell naseer-scent-discovery__container">
        <div className="naseer-scent-discovery__layout">
          <motion.div
            className="naseer-scent-discovery__copy"
            initial={reduceMotion ? false : "hidden"}
            whileInView="visible"
            viewport={{ once: true, amount: 0.32 }}
            variants={reveal}
          >
            <span className="naseer-scent-discovery__eyebrow">
              <i aria-hidden="true" />
              A MORE PERSONAL DISCOVERY
            </span>

            <h2 id="naseer-scent-discovery-title">
              Find the scent
              <em>that feels like you.</em>
            </h2>

            <p className="naseer-scent-discovery__intro">
              Choose the mood you are drawn to. We’ll use it as the starting point
              for a more personal fragrance discovery.
            </p>

            <div className="naseer-scent-discovery__choice-heading">
              <span>WHAT FEELS CLOSEST TO YOU?</span>
              <span>01 / 03</span>
            </div>

            <div
              className="naseer-scent-discovery__moods"
              role="group"
              aria-label="Choose your fragrance mood"
            >
              {moods.map((mood) => {
                const Icon = mood.icon;
                const selected = activeMood === mood.value;

                return (
                  <motion.button
                    key={mood.value}
                    type="button"
                    className={selected ? "is-selected" : ""}
                    onClick={() => setActiveMood(mood.value)}
                    aria-pressed={selected}
                    whileTap={reduceMotion ? undefined : { scale: 0.96 }}
                    transition={{ duration: reduceMotion ? 0 : 0.2 }}
                  >
                    {selected && (
                      <motion.span
                        layoutId="naseer-scent-mood-pill"
                        className="naseer-scent-discovery__mood-active"
                        transition={
                          reduceMotion
                            ? { duration: 0 }
                            : { type: "spring", stiffness: 360, damping: 30 }
                        }
                      />
                    )}
                    <Icon size={15} strokeWidth={1.7} aria-hidden="true" />
                    <span>{mood.label}</span>
                  </motion.button>
                );
              })}
            </div>

            <div className="naseer-scent-discovery__selected-copy" aria-live="polite">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={selectedMood.value}
                  initial={reduceMotion ? false : { opacity: 0, y: 7 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
                  transition={{ duration: reduceMotion ? 0 : 0.24 }}
                >
                  <span>{selectedMood.collection}</span>
                  <p>{selectedMood.description}</p>
                </motion.div>
              </AnimatePresence>
            </div>

            <Link
              href={"/find-your-scent?mood=" + selectedMood.value}
              className="naseer-scent-discovery__cta"
            >
              FIND MY FRAGRANCE
              <span><ArrowRight size={17} strokeWidth={1.7} /></span>
            </Link>

            <span className="naseer-scent-discovery__footnote">
              A few thoughtful questions. A direction to begin.
            </span>
          </motion.div>

          <motion.div
            className={"naseer-scent-discovery__visual naseer-scent-discovery__visual--" + selectedMood.value}
            initial={reduceMotion ? false : { opacity: 0, scale: 0.94, x: 24 }}
            whileInView={{ opacity: 1, scale: 1, x: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={reduceMotion ? { duration: 0 } : { duration: 1, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
          >
            <span className="naseer-scent-discovery__visual-glow" aria-hidden="true" />
            <span className="naseer-scent-discovery__orbit naseer-scent-discovery__orbit--one" aria-hidden="true" />
            <span className="naseer-scent-discovery__orbit naseer-scent-discovery__orbit--two" aria-hidden="true" />
            <span className="naseer-scent-discovery__light-trail" aria-hidden="true" />

            <span className="naseer-scent-discovery__visual-label">
              <Sparkles size={12} strokeWidth={1.5} />
              A MOOD IN MOTION
            </span>

            <div className="naseer-scent-discovery__image-frame">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={selectedMood.value}
                  className="naseer-scent-discovery__image-layer"
                  initial={reduceMotion ? false : { opacity: 0, scale: 0.9, y: 16, rotate: -2 }}
                  animate={{ opacity: 1, scale: 1, y: 0, rotate: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, scale: 1.035, y: -10, rotate: 1.5 }}
                  transition={{ duration: reduceMotion ? 0 : 0.56, ease: [0.22, 1, 0.36, 1] }}
                >
                  <Image
                    src={selectedMood.image}
                    alt={selectedMood.alt}
                    fill
                    sizes="(max-width: 840px) 90vw, 48vw"
                    priority={false}
                    className="naseer-scent-discovery__image"
                  />
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="naseer-scent-discovery__visual-caption">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={selectedMood.value}
                  initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, y: -5 }}
                  transition={{ duration: reduceMotion ? 0 : 0.26 }}
                >
                  <span>{selectedMood.visualNote}</span>
                  <strong>{selectedMood.collection}</strong>
                </motion.div>
              </AnimatePresence>
              <span className="naseer-scent-discovery__visual-mark">N.</span>
            </div>

            <span className="naseer-scent-discovery__particle naseer-scent-discovery__particle--one" aria-hidden="true" />
            <span className="naseer-scent-discovery__particle naseer-scent-discovery__particle--two" aria-hidden="true" />
            <span className="naseer-scent-discovery__particle naseer-scent-discovery__particle--three" aria-hidden="true" />
            <span className="naseer-scent-discovery__particle naseer-scent-discovery__particle--four" aria-hidden="true" />
          </motion.div>
        </div>
      </div>
    </section>
  );
}
