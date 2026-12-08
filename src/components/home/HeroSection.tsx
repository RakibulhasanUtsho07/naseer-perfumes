"use client";

import { useEffect, useRef, useState, type CSSProperties, type TouchEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";

import { products, type FragranceMood } from "@/data/products";

const AUTOPLAY_DURATION = 7200;
const moodAccents: Record<FragranceMood, string> = {
  amber: "#B8742A",
  aquatic: "#4F8F9D",
  "floral-woody": "#8C5A4A",
};
const moodTextAccents: Record<FragranceMood, string> = {
  amber: "#B8742A",
  aquatic: "#4F8F9D",
  "floral-woody": "#B27E6C",
};

function getTagline(tagline: string) {
  return tagline === "[FILL]" ? "A fragrance direction, awaiting its final notes." : tagline;
}

export default function HeroSection() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef(0);
  const reduceMotion = Boolean(useReducedMotion());
  const product = products[activeIndex];

  useEffect(() => {
    if (paused || reduceMotion || products.length < 2) return;
    const timer = window.setInterval(() => {
      setActiveIndex((current) => (current + 1) % products.length);
    }, AUTOPLAY_DURATION);
    return () => window.clearInterval(timer);
  }, [paused, reduceMotion]);

  if (!product) return null;
  const image = product.images.find((item) => item.view === "front") ?? product.images[0];
  if (!image) return null;

  const accentStyle = {
    "--hero-accent": moodAccents[product.mood],
    "--hero-accent-text": moodTextAccents[product.mood],
  } as CSSProperties;

  function showPrevious() {
    setActiveIndex((current) => (current - 1 + products.length) % products.length);
  }

  function showNext() {
    setActiveIndex((current) => (current + 1) % products.length);
  }

  function handleTouchStart(event: TouchEvent<HTMLElement>) {
    touchStartX.current = event.changedTouches[0]?.clientX ?? 0;
  }

  function handleTouchEnd(event: TouchEvent<HTMLElement>) {
    const endX = event.changedTouches[0]?.clientX ?? 0;
    const distance = endX - touchStartX.current;
    if (Math.abs(distance) > 48) {
      setPaused(true);
      if (distance < 0) showNext();
      else showPrevious();
    }
  }

  return (
    <section
      className={`naseer-hero naseer-hero--${product.mood}`}
      style={accentStyle}
      role="region"
      aria-label="Naseer fragrance collections"
      aria-roledescription="carousel"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPaused(false);
      }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <span className="naseer-hero__ambient" aria-hidden="true" />
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          className="naseer-hero__slide"
          key={product.slug}
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduceMotion ? undefined : { opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.7, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="naseer-hero__visual">
            <Image
              src={image.src}
              alt={image.alt}
              fill
              preload={activeIndex === 0}
              sizes="(max-width: 760px) 100vw, 58vw"
              className="naseer-hero__bottle"
            />
            <span className="naseer-hero__visual-glow" aria-hidden="true" />
            <span className="naseer-hero__bottle-mark" aria-hidden="true">
              <span>NASEER</span><small>PERFUMES</small><em>NO. {product.number}</em>
            </span>
          </div>

          <div className="naseer-hero__copy">
            {product.badge === "NEW" && <p className="naseer-hero__eyebrow">NEW LAUNCH</p>}
            {product.badge !== "NEW" && <p className="naseer-hero__eyebrow">{product.collection.toUpperCase()}</p>}
            <span className="naseer-hero__index">CONCEPT {product.number} / 03</span>
            <h1 className="naseer-hero__title">{product.name}</h1>
            <p className="naseer-hero__tagline">{getTagline(product.tagline)}</p>
            <div className="naseer-hero__actions">
              <Link href={`/products/${product.slug}`} className="naseer-hero__cta">
                SHOP NOW <ArrowUpRight size={16} />
              </Link>
              <Link href="/find-your-scent" className="naseer-hero__quiz-link">FIND YOUR SCENT</Link>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>

      <div className="naseer-hero__bottom">
        <div className="naseer-hero__collection-label">
          <span>THE NASEER COLLECTION</span>
          <strong>{product.collection}</strong>
        </div>
        <div className="naseer-hero__controls" aria-label="Hero slide controls">
          <button type="button" onClick={showPrevious} aria-label="Previous fragrance"><ChevronLeft size={17} /></button>
          <div className="naseer-hero__progress">
            {products.map((slide, index) => (
              <button
                type="button"
                key={slide.slug}
                onClick={() => { setActiveIndex(index); setPaused(true); }}
                aria-label={`Show ${slide.collection} slide`}
                aria-current={index === activeIndex ? "true" : undefined}
              >
                <span className="naseer-hero__progress-track">
                  {index === activeIndex && !paused && !reduceMotion ? <span key={activeIndex} className="naseer-hero__progress-fill" /> : null}
                  {index === activeIndex && (paused || reduceMotion) ? <span className="naseer-hero__progress-fill naseer-hero__progress-fill--static" /> : null}
                </span>
              </button>
            ))}
          </div>
          <button type="button" onClick={showNext} aria-label="Next fragrance"><ChevronRight size={17} /></button>
        </div>
      </div>
    </section>
  );
}
