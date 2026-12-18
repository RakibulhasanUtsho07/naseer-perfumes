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
  Gem,
  Leaf,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";

import type { FragranceMood } from "@/data/products";

type MoodOption = {
  value: FragranceMood;
  label: string;
  collection: string;
  descriptor: string;
  description: string;
  image: string;
  alt: string;
  accent: string;
  icon: typeof Flame;
};

const moods: MoodOption[] = [
  {
    value: "amber",
    label: "Warm",
    collection: "Warm & Amber",
    descriptor: "RICH & WARM",
    description: "Drawn to warmth and depth? Start with an amber-inspired direction.",
    image: "/images/products/amber/front.webp",
    alt: "Naseer warm amber fragrance bottle",
    accent: "#e5ae62",
    icon: Flame,
  },
  {
    value: "aquatic",
    label: "Fresh",
    collection: "Fresh & Aquatic",
    descriptor: "CLEAN & ENERGETIC",
    description: "Prefer a clear, open feeling? Explore a fresh and aquatic direction.",
    image: "/images/products/aquatic/front.webp",
    alt: "Naseer fresh aquatic fragrance bottle",
    accent: "#86cbd6",
    icon: Droplets,
  },
  {
    value: "floral-woody",
    label: "Floral",
    collection: "Floral & Woody",
    descriptor: "SOFT & ROMANTIC",
    description: "Looking for an expressive yet grounded mood? Begin with floral and woody character.",
    image: "/images/products/floral-woody/front.webp",
    alt: "Naseer floral and woody fragrance bottle",
    accent: "#df9ab3",
    icon: Flower2,
  },
];

const benefits = [
  {
    icon: Gem,
    title: "Personalized Match",
    detail: "A direction shaped around your mood",
  },
  {
    icon: Zap,
    title: "Guided Discovery",
    detail: "Four simple steps to explore",
  },
  {
    icon: Leaf,
    title: "Three Fragrance Directions",
    detail: "Warm, fresh and floral profiles",
  },
  {
    icon: ShieldCheck,
    title: "Thoughtful Experience",
    detail: "Your answers stay in this session",
  },
] satisfies {
  icon: typeof Gem;
  title: string;
  detail: string;
}[];

const reveal: Variants = {
  hidden: { opacity: 0, y: 24, filter: "blur(7px)" },
  visible: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: { duration: 0.78, ease: [0.22, 1, 0.36, 1] },
  },
};

export default function InteractiveScentFinderSection() {
  const [activeMood, setActiveMood] = useState<FragranceMood>("amber");
  const reduceMotion = Boolean(useReducedMotion());
  const selectedMood = moods.find((mood) => mood.value === activeMood) ?? moods[0];

  const sectionStyle = {
    "--scent-reference-accent": selectedMood.accent,
  } as CSSProperties;

  const floatTransition = reduceMotion
    ? { duration: 0 }
    : {
        duration: 5.4,
        ease: "easeInOut" as const,
        repeat: Infinity,
        repeatType: "reverse" as const,
      };

  return (
    <section
      className="naseer-scent-reference"
      aria-labelledby="naseer-scent-reference-title"
      data-active-mood={activeMood}
      style={sectionStyle}
    >
      <div className="naseer-scent-reference__ambient naseer-scent-reference__ambient--gold" aria-hidden="true" />
      <div className="naseer-scent-reference__ambient naseer-scent-reference__ambient--rose" aria-hidden="true" />
      <div className="naseer-scent-reference__grain" aria-hidden="true" />
      <div className="naseer-scent-reference__vignette" aria-hidden="true" />

      <div className="container-shell naseer-scent-reference__container">
        <motion.header
          className="naseer-scent-reference__header"
          initial={reduceMotion ? false : "hidden"}
          whileInView="visible"
          viewport={{ once: true, amount: 0.35 }}
          variants={reveal}
        >
          <span className="naseer-scent-reference__eyebrow">
            <i aria-hidden="true" />
            INTERACTIVE EXPERIENCE
            <i aria-hidden="true" />
          </span>
          <h2 id="naseer-scent-reference-title">
            Find Your Perfect <em>Scent</em>
          </h2>
          <p>
            Tell us your mood, and let us guide you to the fragrance
            <br className="naseer-scent-reference__desktop-break" /> that matches your vibe.
          </p>
        </motion.header>

        <div className="naseer-scent-reference__composition">
          <motion.div
            className="naseer-scent-reference__bottle-stage"
            initial={reduceMotion ? false : { opacity: 0, x: -28, scale: 0.94 }}
            whileInView={{ opacity: 1, x: 0, scale: 1 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={reduceMotion ? { duration: 0 } : { duration: 1, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            aria-label="Naseer warm amber fragrance"
          >
            <span className="naseer-scent-reference__stage-halo" aria-hidden="true" />
            <span className="naseer-scent-reference__stage-orbit naseer-scent-reference__stage-orbit--one" aria-hidden="true" />
            <span className="naseer-scent-reference__stage-orbit naseer-scent-reference__stage-orbit--two" aria-hidden="true" />
            <span className="naseer-scent-reference__stage-glint naseer-scent-reference__stage-glint--one" aria-hidden="true" />
            <span className="naseer-scent-reference__stage-glint naseer-scent-reference__stage-glint--two" aria-hidden="true" />
            <span className="naseer-scent-reference__petal naseer-scent-reference__petal--one" aria-hidden="true" />
            <span className="naseer-scent-reference__petal naseer-scent-reference__petal--two" aria-hidden="true" />
            <span className="naseer-scent-reference__petal naseer-scent-reference__petal--three" aria-hidden="true" />
            <span className="naseer-scent-reference__stone" aria-hidden="true" />

            <motion.div
              className="naseer-scent-reference__bottle-wrap"
              animate={reduceMotion ? undefined : { y: [0, -8, 0], rotate: [-0.8, 0.8, -0.8] }}
              transition={floatTransition}
            >
              <Image
                src="/images/products/amber/front.webp"
                alt="Naseer Perfumes warm amber fragrance bottle"
                fill
                sizes="(max-width: 680px) 70vw, (max-width: 1040px) 36vw, 27vw"
                className="naseer-scent-reference__bottle-image"
                priority={false}
              />
            </motion.div>

            <span className="naseer-scent-reference__stage-signature" aria-hidden="true">N.</span>
          </motion.div>

          <motion.div
            className="naseer-scent-reference__finder"
            initial={reduceMotion ? false : { opacity: 0, y: 22 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={reduceMotion ? { duration: 0 } : { duration: 0.78, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="naseer-scent-reference__choice-heading">
              <span>CHOOSE THE MOOD THAT FEELS LIKE YOU</span>
              <span>01 <i /> 03</span>
            </div>

            <div
              className="naseer-scent-reference__moods"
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
                    data-mood={mood.value}
                    onClick={() => setActiveMood(mood.value)}
                    aria-pressed={selected}
                    whileHover={reduceMotion ? undefined : { y: -4, scale: 1.015 }}
                    whileTap={reduceMotion ? undefined : { scale: 0.97 }}
                    transition={{ duration: reduceMotion ? 0 : 0.22 }}
                    style={{ "--mood-accent": mood.accent } as CSSProperties}
                  >
                    {selected ? (
                      <motion.span
                        layoutId="naseer-scent-reference-active"
                        className="naseer-scent-reference__mood-active"
                        transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 360, damping: 28 }}
                      />
                    ) : null}
                    <Icon size={19} strokeWidth={1.55} aria-hidden="true" />
                    <strong>{mood.label}</strong>
                    <small>{mood.collection}</small>
                    <span className="naseer-scent-reference__mood-check" aria-hidden="true">✓</span>
                  </motion.button>
                );
              })}
            </div>

            <div className="naseer-scent-reference__selected-copy" aria-live="polite">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={selectedMood.value}
                  initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
                  transition={{ duration: reduceMotion ? 0 : 0.25 }}
                >
                  <span>{selectedMood.descriptor}</span>
                  <p>{selectedMood.description}</p>
                </motion.div>
              </AnimatePresence>
            </div>

            <Link
              href={"/find-your-scent?mood=" + selectedMood.value}
              className="naseer-scent-reference__cta"
            >
              <Sparkles size={14} strokeWidth={1.7} aria-hidden="true" />
              FIND MY FRAGRANCE
              <span><ArrowRight size={16} strokeWidth={1.7} /></span>
            </Link>
          </motion.div>

          <motion.div
            className={"naseer-scent-reference__preview naseer-scent-reference__preview--" + selectedMood.value}
            initial={reduceMotion ? false : { opacity: 0, x: 26, rotate: 3, scale: 0.94 }}
            whileInView={{ opacity: 1, x: 0, rotate: 0, scale: 1 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={reduceMotion ? { duration: 0 } : { duration: 0.9, delay: 0.22, ease: [0.22, 1, 0.36, 1] }}
            whileHover={reduceMotion ? undefined : { y: -7, rotate: -1, transition: { duration: 0.32 } }}
          >
            <span className="naseer-scent-reference__preview-glow" aria-hidden="true" />
            <span className="naseer-scent-reference__preview-orbit" aria-hidden="true" />
            <div className="naseer-scent-reference__preview-image">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={selectedMood.value}
                  className="naseer-scent-reference__preview-image-layer"
                  initial={reduceMotion ? false : { opacity: 0, scale: 0.9, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, scale: 1.04, y: -7 }}
                  transition={{ duration: reduceMotion ? 0 : 0.46, ease: [0.22, 1, 0.36, 1] }}
                >
                  <Image
                    src={selectedMood.image}
                    alt={selectedMood.alt}
                    fill
                    sizes="(max-width: 680px) 38vw, 18vw"
                    className="naseer-scent-reference__preview-bottle"
                  />
                </motion.div>
              </AnimatePresence>
            </div>
            <div className="naseer-scent-reference__preview-copy" aria-live="polite">
              <span>YOUR PERFECT SCENT</span>
              <AnimatePresence mode="wait" initial={false}>
                <motion.strong
                  key={selectedMood.value}
                  initial={reduceMotion ? false : { opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, y: -5 }}
                  transition={{ duration: reduceMotion ? 0 : 0.22 }}
                >
                  {selectedMood.collection}
                </motion.strong>
              </AnimatePresence>
              <Link href={"/find-your-scent?mood=" + selectedMood.value}>
                EXPLORE <ArrowRight size={11} />
              </Link>
            </div>
            <span className="naseer-scent-reference__preview-corner" aria-hidden="true">N.</span>
          </motion.div>
        </div>

        <motion.div
          className="naseer-scent-reference__benefits"
          initial={reduceMotion ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.35 }}
          transition={reduceMotion ? { duration: 0 } : { duration: 0.68, delay: 0.12 }}
        >
          {benefits.map((benefit, index) => {
            const Icon = benefit.icon;
            return (
              <div className="naseer-scent-reference__benefit" key={benefit.title}>
                <Icon size={20} strokeWidth={1.45} aria-hidden="true" />
                <div>
                  <strong>{benefit.title}</strong>
                  <span>{benefit.detail}</span>
                </div>
                {index < benefits.length - 1 ? <i aria-hidden="true" /> : null}
              </div>
            );
          })}
        </motion.div>
      </div>
    </section>
  );
}
