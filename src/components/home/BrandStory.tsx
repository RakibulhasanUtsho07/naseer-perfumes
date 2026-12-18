"use client";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Compass,
  Headset,
  ScanEye,
  Sparkles,
} from "lucide-react";
import { motion, useReducedMotion, type Variants } from "framer-motion";

const features = [
  {
    icon: Compass,
    title: "Explore Your Direction",
    description: "Discover three fragrance directions, each with its own character.",
    action: "EXPLORE COLLECTION",
    href: "/collection",
  },
  {
    icon: Sparkles,
    title: "Find Your Signature",
    description: "A guided scent finder helps you choose where to begin.",
    action: "FIND YOUR SCENT",
    href: "/find-your-scent",
  },
  {
    icon: ScanEye,
    title: "Look Closer",
    description: "Explore product perspectives and interactive 3D views.",
    action: "VIEW THE DETAILS",
    href: "/collection",
  },
  {
    icon: Headset,
    title: "Speak With Naseer",
    description: "Have a question about a fragrance? Get in touch with us.",
    action: "CONTACT US",
    href: "/contact",
  },
] as const;

const featureVariants: Variants = {
  hidden: { opacity: 0, y: 24, scale: 0.985 },
  visible: (index: number) => ({
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      delay: index * 0.1,
      duration: 0.68,
      ease: [0.22, 1, 0.36, 1],
    },
  }),
};

export default function BrandStory() {
  const reduceMotion = Boolean(useReducedMotion());

  return (
    <section
      id="story"
      className="naseer-brand-signature"
      aria-labelledby="naseer-brand-signature-title"
    >
      <span className="naseer-brand-signature__ambient naseer-brand-signature__ambient--gold" aria-hidden="true" />
      <span className="naseer-brand-signature__ambient naseer-brand-signature__ambient--rose" aria-hidden="true" />
      <span className="naseer-brand-signature__silk naseer-brand-signature__silk--left" aria-hidden="true" />
      <span className="naseer-brand-signature__silk naseer-brand-signature__silk--right" aria-hidden="true" />
      <span className="naseer-brand-signature__grain" aria-hidden="true" />

      <div className="container-shell naseer-brand-signature__container">
        <div className="naseer-brand-signature__topline">
          <span><i aria-hidden="true" /> OUR SIGNATURE</span>
          <span>THE NASEER FRAGRANCE EXPERIENCE</span>
        </div>

        <div className="naseer-brand-signature__main">
          <motion.div
            className="naseer-brand-signature__copy"
            initial={reduceMotion ? false : { opacity: 0, x: -28, filter: "blur(7px)" }}
            whileInView={{ opacity: 1, x: 0, filter: "blur(0px)" }}
            viewport={{ once: true, amount: 0.28 }}
            transition={reduceMotion ? { duration: 0 } : { duration: 0.82, ease: [0.22, 1, 0.36, 1] }}
          >
            <span className="naseer-brand-signature__eyebrow">
              <i aria-hidden="true" />
              A PERSONAL FRAGRANCE
              <i aria-hidden="true" />
            </span>

            <h2 id="naseer-brand-signature-title">
              A Fragrance
              <br />
              Beyond <em>Time</em>
            </h2>

            <p className="naseer-brand-signature__description">
              More than a scent — it is a journey of elegance, confidence and
              personal expression. Discover a fragrance direction that feels
              like your own.
            </p>

            <Link href="/our-story" className="naseer-brand-signature__cta">
              EXPLORE OUR STORY
              <span><ArrowRight size={17} strokeWidth={1.7} /></span>
            </Link>
          </motion.div>

          <motion.div
            className="naseer-brand-signature__stage"
            initial={reduceMotion ? false : { opacity: 0, x: 32, scale: 0.94 }}
            whileInView={{ opacity: 1, x: 0, scale: 1 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={reduceMotion ? { duration: 0 } : { duration: 1, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            aria-label="Naseer amber fragrance bottle display"
          >
            <span className="naseer-brand-signature__arch" aria-hidden="true" />
            <span className="naseer-brand-signature__halo" aria-hidden="true" />
            <span className="naseer-brand-signature__orbit naseer-brand-signature__orbit--one" aria-hidden="true" />
            <span className="naseer-brand-signature__orbit naseer-brand-signature__orbit--two" aria-hidden="true" />
            <span className="naseer-brand-signature__light-trail" aria-hidden="true" />
            <span className="naseer-brand-signature__stone" aria-hidden="true" />

            <motion.div
              className="naseer-brand-signature__bottle"
              animate={reduceMotion ? undefined : { y: [0, -8, 0], rotate: [-0.7, 0.7, -0.7] }}
              transition={reduceMotion ? { duration: 0 } : {
                duration: 5.6,
                ease: "easeInOut",
                repeat: Infinity,
              }}
            >
              <Image
                src="/images/products/amber/front.webp"
                alt="Naseer Perfumes amber fragrance bottle"
                fill
                sizes="(max-width: 760px) 78vw, (max-width: 1100px) 54vw, 48vw"
                className="naseer-brand-signature__bottle-image"
              />
            </motion.div>

            <span className="naseer-brand-signature__flower naseer-brand-signature__flower--one" aria-hidden="true" />
            <span className="naseer-brand-signature__flower naseer-brand-signature__flower--two" aria-hidden="true" />
            <span className="naseer-brand-signature__petal naseer-brand-signature__petal--one" aria-hidden="true" />
            <span className="naseer-brand-signature__petal naseer-brand-signature__petal--two" aria-hidden="true" />
            <span className="naseer-brand-signature__petal naseer-brand-signature__petal--three" aria-hidden="true" />
            <span className="naseer-brand-signature__spark naseer-brand-signature__spark--one" aria-hidden="true" />
            <span className="naseer-brand-signature__spark naseer-brand-signature__spark--two" aria-hidden="true" />
            <span className="naseer-brand-signature__stage-mark" aria-hidden="true">N.</span>
          </motion.div>
        </div>

        <div className="naseer-brand-signature__features">
          {features.map((feature, index) => {
            const Icon = feature.icon;
            return (
              <motion.article
                key={feature.title}
                className="naseer-brand-signature__feature"
                custom={index}
                initial={reduceMotion ? false : "hidden"}
                whileInView="visible"
                viewport={{ once: true, amount: 0.2 }}
                variants={featureVariants}
                whileHover={reduceMotion ? undefined : {
                  y: -7,
                  transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] },
                }}
              >
                <Link href={feature.href} className="naseer-brand-signature__feature-link">
                  <span className="naseer-brand-signature__feature-icon">
                    <Icon size={23} strokeWidth={1.45} aria-hidden="true" />
                  </span>
                  <span className="naseer-brand-signature__feature-copy">
                    <strong>{feature.title}</strong>
                    <small>{feature.description}</small>
                  </span>
                  <span className="naseer-brand-signature__feature-arrow" aria-hidden="true">
                    <ArrowUpRight size={15} strokeWidth={1.6} />
                  </span>
                  <span className="naseer-brand-signature__feature-sweep" aria-hidden="true" />
                </Link>
              </motion.article>
            );
          })}
        </div>

        <motion.div
          className="naseer-brand-signature__signature"
          initial={reduceMotion ? false : { opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.5 }}
          transition={reduceMotion ? { duration: 0 } : { duration: 0.65, delay: 0.16 }}
        >
          <i aria-hidden="true" />
          <div>
            <span>NASEER PERFUMES</span>
            <small>ELEGANCE IN EVERY DROP</small>
          </div>
          <i aria-hidden="true" />
        </motion.div>
      </div>
    </section>
  );
}
