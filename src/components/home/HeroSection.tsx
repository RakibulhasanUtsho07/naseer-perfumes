"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, type PointerEvent } from "react";
import {
  ArrowDown,
  ArrowUpRight,
  MoveUpRight,
} from "lucide-react";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";

const fragranceDirections = [
  "Warm & Amber",
  "Fresh & Aquatic",
  "Floral & Woody",
];

const particles = [
  { top: "16%", left: "10%", delay: "0s", duration: "10s", size: 2 },
  { top: "28%", left: "28%", delay: "1.2s", duration: "12s", size: 3 },
  { top: "12%", left: "70%", delay: "2.1s", duration: "11s", size: 2 },
  { top: "38%", left: "84%", delay: "0.8s", duration: "9s", size: 2 },
  { top: "68%", left: "14%", delay: "2.8s", duration: "13s", size: 2 },
  { top: "76%", left: "42%", delay: "1.6s", duration: "10s", size: 3 },
  { top: "61%", left: "91%", delay: "3.4s", duration: "12s", size: 2 },
  { top: "88%", left: "70%", delay: "0.4s", duration: "11s", size: 2 },
  { top: "48%", left: "6%", delay: "4s", duration: "14s", size: 2 },
  { top: "22%", left: "94%", delay: "2.4s", duration: "10s", size: 3 },
];

export default function HeroSection() {
  const heroRef = useRef<HTMLElement | null>(null);
  const reduceMotion = Boolean(useReducedMotion());

  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const smoothPointerX = useSpring(pointerX, {
    stiffness: 90,
    damping: 24,
    mass: 0.7,
  });
  const smoothPointerY = useSpring(pointerY, {
    stiffness: 90,
    damping: 24,
    mass: 0.7,
  });
  const bottleX = useTransform(smoothPointerX, [-1, 1], [-13, 13]);
  const bottleY = useTransform(smoothPointerY, [-1, 1], [-9, 9]);

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const sceneY = useTransform(scrollYProgress, [0, 1], [0, 56]);
  const sceneOpacity = useTransform(scrollYProgress, [0, 0.9], [1, 0.82]);

  function handlePointerMove(event: PointerEvent<HTMLElement>) {
    if (reduceMotion || event.pointerType !== "mouse") return;

    const bounds = event.currentTarget.getBoundingClientRect();
    pointerX.set(((event.clientX - bounds.left) / bounds.width) * 2 - 1);
    pointerY.set(((event.clientY - bounds.top) / bounds.height) * 2 - 1);
  }

  function resetPointer() {
    pointerX.set(0);
    pointerY.set(0);
  }

  return (
    <motion.section
      ref={heroRef}
      className="naseer-cinematic-hero"
      aria-labelledby="naseer-cinematic-hero-title"
      onPointerMove={handlePointerMove}
      onPointerLeave={resetPointer}
    >
      <div className="naseer-cinematic-hero__backdrop" aria-hidden="true" />
      <div className="naseer-cinematic-hero__grain" aria-hidden="true" />
      <div className="naseer-cinematic-hero__edge-light" aria-hidden="true" />

      <div className="naseer-cinematic-hero__particles" aria-hidden="true">
        {particles.map((particle, index) => (
          <span
            key={index}
            style={{
              top: particle.top,
              left: particle.left,
              width: particle.size,
              height: particle.size,
              animationDelay: particle.delay,
              animationDuration: particle.duration,
            }}
          />
        ))}
      </div>

      <div className="naseer-cinematic-hero__inner">
        <motion.div
          className="naseer-cinematic-hero__copy"
          initial={reduceMotion ? false : { opacity: 0, x: -34 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{
            duration: reduceMotion ? 0 : 0.9,
            delay: reduceMotion ? 0 : 0.18,
            ease: "easeOut",
          }}
        >
          <p className="naseer-cinematic-hero__eyebrow">
            <span>Exquisite Collection</span>
            <i aria-hidden="true" />
          </p>

          <h1 id="naseer-cinematic-hero-title">
            <span>A scent that</span>
            <span>feels <em>unmistakably</em></span>
            <span><em>yours.</em></span>
          </h1>

          <p className="naseer-cinematic-hero__description">
            Explore the Naseer Perfumes collection: three fragrance concepts,
            each with a distinct point of view and room for your own signature.
          </p>

          <div className="naseer-cinematic-hero__actions">
            <Link href="#collection" className="naseer-cinematic-hero__primary">
              <span>Explore collection</span>
              <ArrowUpRight size={16} strokeWidth={1.6} />
            </Link>
            <Link href="#story" className="naseer-cinematic-hero__secondary">
              Discover our story
            </Link>
          </div>
        </motion.div>

        <motion.div
          className="naseer-cinematic-hero__visual"
          style={reduceMotion ? undefined : { y: sceneY, opacity: sceneOpacity }}
        >
          <div className="naseer-cinematic-hero__spotlight" aria-hidden="true" />
          <div className="naseer-cinematic-hero__orbit naseer-cinematic-hero__orbit--outer" aria-hidden="true">
            <span />
          </div>
          <div className="naseer-cinematic-hero__orbit naseer-cinematic-hero__orbit--inner" aria-hidden="true">
            <span />
          </div>

          <div className="naseer-cinematic-hero__reflection" aria-hidden="true">
            <Image
              src="/images/products/amber/hero-bottle.svg"
              alt=""
              fill
              sizes="(max-width: 760px) 90vw, 48vw"
            />
          </div>

          <div className="naseer-cinematic-hero__bottle-wrap">
            <motion.div
              className="naseer-cinematic-hero__bottle-motion"
              style={reduceMotion ? undefined : { x: bottleX, y: bottleY }}
              initial={reduceMotion ? false : { opacity: 0, y: 48, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{
                opacity: { duration: reduceMotion ? 0 : 1.1, delay: reduceMotion ? 0 : 0.12 },
                y: { duration: reduceMotion ? 0 : 1.25, delay: reduceMotion ? 0 : 0.1, ease: [0.2, 0.8, 0.2, 1] },
                scale: { duration: reduceMotion ? 0 : 1.4, delay: reduceMotion ? 0 : 0.08, ease: "easeOut" },
              }}
            >
              <Link
                href="/products/fragrance-concept-01"
                className="naseer-cinematic-hero__product-link"
                aria-label="Explore Fragrance Concept 01"
              >
                <Image
                  src="/images/products/amber/hero-bottle.svg"
                  alt="Naseer Perfumes Fragrance Concept 01 in a warm amber glass bottle"
                  fill
                  sizes="(max-width: 760px) 92vw, 52vw"
                  preload
                />
              </Link>
            </motion.div>
          </div>

          <div className="naseer-cinematic-hero__pedestal" aria-hidden="true">
            <span />
          </div>
          <div className="naseer-cinematic-hero__floor-reflection" aria-hidden="true" />
          <span className="naseer-cinematic-hero__visual-caption">
            FRAGRANCE CONCEPT 01 <i /> WARM &amp; AMBER
          </span>
        </motion.div>

        <motion.aside
          className="naseer-cinematic-hero__aside"
          initial={reduceMotion ? false : { opacity: 0, x: 28 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{
            duration: reduceMotion ? 0 : 0.85,
            delay: reduceMotion ? 0 : 0.55,
            ease: "easeOut",
          }}
        >
          <span className="naseer-cinematic-hero__aside-kicker">
            The world of Naseer
          </span>
          <p>
            Fragrance is more than a finishing touch. Discover a world shaped
            around character, mood and personal expression.
          </p>

          <div className="naseer-cinematic-hero__directions">
            {fragranceDirections.map((direction, index) => (
              <span key={direction}>
                <small>0{index + 1}</small>
                {direction}
              </span>
            ))}
          </div>

          <Link href="#collection" className="naseer-cinematic-hero__aside-link">
            Explore the collection <MoveUpRight size={14} />
          </Link>
        </motion.aside>
      </div>

      <div className="naseer-cinematic-hero__footer" aria-hidden="true">
        <span>NA / 001</span>
        <span className="naseer-cinematic-hero__footer-line" />
        <span><ArrowDown size={12} /> SCROLL TO DISCOVER</span>
      </div>
    </motion.section>
  );
}
