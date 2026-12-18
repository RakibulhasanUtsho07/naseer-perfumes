"use client";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Gem,
  Gift,
  Heart,
  Sparkles,
} from "lucide-react";
import { motion, useReducedMotion, type Variants } from "framer-motion";

import { discoverySetConfig, giftingConfig } from "@/config/storefront";

const benefits = [
  {
    icon: Gift,
    title: "Considered Presentation",
    detail: "A thoughtful first impression",
  },
  {
    icon: Gem,
    title: "A Personal Touch",
    detail: "Made to feel more meaningful",
  },
  {
    icon: Heart,
    title: "A Lasting Impression",
    detail: "More than a simple gesture",
  },
  {
    icon: Sparkles,
    title: "Timeless Elegance",
    detail: "A moment worth remembering",
  },
] as const;

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 34, filter: "blur(7px)" },
  visible: (index: number) => ({
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: {
      delay: index * 0.14,
      duration: 0.78,
      ease: [0.22, 1, 0.36, 1],
    },
  }),
};

export default function DiscoveryGiftSection() {
  const reduceMotion = Boolean(useReducedMotion());
  if (!discoverySetConfig.visible && !giftingConfig.visible) return null;

  return (
    <section
      className="naseer-discovery-gifting"
      aria-labelledby="discovery-gifting-heading"
    >
      <span className="naseer-discovery-gifting__ambient naseer-discovery-gifting__ambient--gold" aria-hidden="true" />
      <span className="naseer-discovery-gifting__ambient naseer-discovery-gifting__ambient--rose" aria-hidden="true" />
      <span className="naseer-discovery-gifting__silk naseer-discovery-gifting__silk--one" aria-hidden="true" />
      <span className="naseer-discovery-gifting__silk naseer-discovery-gifting__silk--two" aria-hidden="true" />
      <span className="naseer-discovery-gifting__petal naseer-discovery-gifting__petal--one" aria-hidden="true" />
      <span className="naseer-discovery-gifting__petal naseer-discovery-gifting__petal--two" aria-hidden="true" />
      <span className="naseer-discovery-gifting__petal naseer-discovery-gifting__petal--three" aria-hidden="true" />

      <div className="container-shell naseer-discovery-gifting__container">
        <motion.header
          className="naseer-discovery-gifting__heading"
          initial={reduceMotion ? false : { opacity: 0, y: 24, filter: "blur(6px)" }}
          whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          viewport={{ once: true, amount: 0.3 }}
          transition={reduceMotion ? { duration: 0 } : { duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
        >
          <span className="naseer-discovery-gifting__eyebrow">
            <Gift size={15} strokeWidth={1.5} aria-hidden="true" />
            DISCOVERY SET &amp; GIFTING
          </span>
          <h2 id="discovery-gifting-heading">
            Discover something
            <br />
            <em>worth remembering.</em>
          </h2>
          <p>
            A thoughtful way to explore fragrance or make someone&apos;s moment special.
          </p>
        </motion.header>

        <div className="naseer-discovery-gifting__grid">
          {discoverySetConfig.visible && (
            <motion.article
              className="naseer-discovery-card"
              custom={0}
              initial={reduceMotion ? false : "hidden"}
              whileInView="visible"
              viewport={{ once: true, amount: 0.22 }}
              variants={cardVariants}
              whileHover={reduceMotion ? undefined : { y: -7, transition: { duration: 0.3 } }}
            >
              <div className="naseer-discovery-card__visual" aria-label="Illustrative discovery set presentation">
                <span className="naseer-discovery-card__visual-glow" aria-hidden="true" />
                <span className="naseer-discovery-card__visual-orbit" aria-hidden="true" />
                <div className="naseer-discovery-card__box">
                  <div className="naseer-discovery-card__lid">
                    <span className="naseer-discovery-card__monogram">N.</span>
                    <small>NASEER PERFUMES</small>
                  </div>
                  <div className="naseer-discovery-card__insert">
                    {[0, 1, 2].map((item) => (
                      <span className={"naseer-discovery-card__vial naseer-discovery-card__vial--" + item} key={item}>
                        <i aria-hidden="true" />
                        <b aria-hidden="true" />
                        <small aria-hidden="true">N.</small>
                      </span>
                    ))}
                  </div>
                </div>
                <span className="naseer-discovery-card__visual-caption">AN ILLUSTRATIVE CONCEPT</span>
                <span className="naseer-discovery-card__visual-flower" aria-hidden="true" />
              </div>

              <div className="naseer-discovery-card__copy">
                <span className="naseer-discovery-card__number">01 <i /> THE DISCOVERY SET</span>
                <h3>Discover at<br />your own pace.</h3>
                <span className="naseer-discovery-card__status">IN DEVELOPMENT</span>
                <p>
                  Explore the fragrance collection at your own pace. Ask us about
                  confirmed formats, availability and pricing.
                </p>
                <Link href="/contact" className="naseer-discovery-card__link">
                  ASK ABOUT THE DISCOVERY SET
                  <ArrowRight size={16} strokeWidth={1.6} />
                </Link>
              </div>
              <span className="naseer-discovery-card__sweep" aria-hidden="true" />
            </motion.article>
          )}

          {giftingConfig.visible && (
            <motion.article
              className="naseer-gifting-card"
              custom={1}
              initial={reduceMotion ? false : "hidden"}
              whileInView="visible"
              viewport={{ once: true, amount: 0.22 }}
              variants={cardVariants}
              whileHover={reduceMotion ? undefined : { y: -7, transition: { duration: 0.3 } }}
            >
              <div className="naseer-gifting-card__visual" aria-label="Illustrative fragrance gift presentation">
                <span className="naseer-gifting-card__visual-glow" aria-hidden="true" />
                <span className="naseer-gifting-card__visual-orbit" aria-hidden="true" />
                <div className="naseer-gifting-card__box">
                  <span className="naseer-gifting-card__ribbon naseer-gifting-card__ribbon--vertical" aria-hidden="true" />
                  <span className="naseer-gifting-card__ribbon naseer-gifting-card__ribbon--horizontal" aria-hidden="true" />
                  <span className="naseer-gifting-card__bow" aria-hidden="true" />
                  <span className="naseer-gifting-card__box-mark">N.</span>
                  <small>NASEER PERFUMES</small>
                </div>
                <motion.div
                  className="naseer-gifting-card__bottle"
                  animate={reduceMotion ? undefined : { y: [0, -6, 0], rotate: [1.5, -1.5, 1.5] }}
                  transition={reduceMotion ? { duration: 0 } : { duration: 5.3, repeat: Infinity, ease: "easeInOut" }}
                >
                  <Image
                    src="/images/products/amber/front.webp"
                    alt="Naseer Perfumes amber fragrance bottle shown with an illustrative gift presentation"
                    fill
                    sizes="(max-width: 760px) 34vw, 18vw"
                    className="naseer-gifting-card__bottle-image"
                  />
                </motion.div>
                <span className="naseer-gifting-card__visual-caption">A GIFTING CONCEPT</span>
                <span className="naseer-gifting-card__flower" aria-hidden="true" />
              </div>

              <div className="naseer-gifting-card__copy">
                <span className="naseer-gifting-card__number">02 <i /> THE ART OF GIFTING</span>
                <h3>A fragrance,<br />thoughtfully given.</h3>
                <span className="naseer-gifting-card__status">ENQUIRE FOR CURRENT OPTIONS</span>
                <p>
                  Make a meaningful moment with a considered fragrance gift.
                  Contact us for current arrangements and availability.
                </p>
                <Link href="/contact" className="naseer-gifting-card__link">
                  GIFTING ENQUIRIES
                  <ArrowRight size={16} strokeWidth={1.6} />
                </Link>
              </div>
              <span className="naseer-gifting-card__sweep" aria-hidden="true" />
            </motion.article>
          )}
        </div>

        <motion.div
          className="naseer-discovery-gifting__benefits"
          initial={reduceMotion ? false : { opacity: 0, y: 22 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.28 }}
          transition={reduceMotion ? { duration: 0 } : { duration: 0.72, delay: 0.12 }}
        >
          {benefits.map((benefit, index) => {
            const Icon = benefit.icon;
            return (
              <div className="naseer-discovery-gifting__benefit" key={benefit.title}>
                <Icon size={22} strokeWidth={1.5} aria-hidden="true" />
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
