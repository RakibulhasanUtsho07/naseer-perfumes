"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore, type FocusEvent } from "react";

const slides = [
  {
    id: "ethereal-essence",
    eyebrow: "Exquisite Collection",
    title: ["Ethereal", "Essence"],
    copy: "Step into a world where fragrance meets character. At Naseer, each fragrance concept offers a distinct point of view. Explore three fragrance directions and discover the expression that feels uniquely yours.",
    statValue: "3",
    statLabel: "fragrance directions",
  },
  {
    id: "amber-afterglow",
    eyebrow: "A New Expression",
    title: ["Amber", "Afterglow"],
    copy: "TODO — Replace this draft with the approved story for the next fragrance campaign before launch.",
    statValue: "TODO",
    statLabel: "campaign detail",
  },
  {
    id: "a-signature-of-your-own",
    eyebrow: "The Art of Presence",
    title: ["A Signature", "of Your Own"],
    copy: "TODO — Add the approved collection description and verified product details for this campaign before launch.",
    statValue: "TODO",
    statLabel: "metric to confirm",
  },
];

const HERO_STAGE = "/images/hero/naseer-cinematic-stage.webp";
const HERO_BOTTLE = "/images/products/amber/hero-bottle.svg";

function subscribeToReducedMotion(callback: () => void) {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

function getReducedMotionSnapshot() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getReducedMotionServerSnapshot() {
  return false;
}

export default function HeroSection() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const reduceMotion = useSyncExternalStore(
    subscribeToReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );
  const activeSlide = slides[activeIndex] ?? slides[0];

  useEffect(() => {
    if (reduceMotion || isPaused) return;

    const timeout = window.setTimeout(() => {
      setActiveIndex((current) => (current + 1) % slides.length);
    }, 6000);

    return () => window.clearTimeout(timeout);
  }, [activeIndex, isPaused, reduceMotion]);

  function handleBlur(event: FocusEvent<HTMLElement>) {
    const nextTarget = event.relatedTarget;
    if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) {
      setIsPaused(false);
    }
  }

  return (
    <section
      className="aura-hero"
      aria-labelledby="hero-title"
      data-active-slide={activeSlide.id}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={handleBlur}
    >
      <div className="aura-hero__backdrop" aria-hidden="true">
        <Image
          src={HERO_STAGE}
          alt=""
          fill
          sizes="100vw"
          priority
          className="aura-hero__backdrop-image"
        />
        <span className="aura-hero__backdrop-shade" />
      </div>

      <div className="aura-hero__grid">
        <div className="aura-hero__left">
          <div className="aura-hero__copy" key={`${activeSlide.id}-copy`} aria-live="polite">
            <p className="aura-hero__eyebrow">{activeSlide.eyebrow}</p>
            <h1 id="hero-title">
              {activeSlide.title.map((line) => <span key={line}>{line}</span>)}
            </h1>
            <Link href="/collection" className="aura-hero__explore">
              Explore
            </Link>
          </div>
        </div>

        <div className="aura-hero__scene" aria-label="Naseer perfume bottle on an amber-lit display">
          <Image
            key={`${activeSlide.id}-stage`}
            src={HERO_STAGE}
            alt=""
            fill
            sizes="(min-width: 1024px) 42vw, 100vw"
            className="aura-hero__sharp-stage"
            priority
            aria-hidden="true"
          />

          <div className="aura-hero__pedestal-light" aria-hidden="true" />
          <div className="aura-hero__bottle-reflection" aria-hidden="true">
            <Image src={HERO_BOTTLE} alt="" fill sizes="(min-width: 1024px) 30vw, 80vw" />
          </div>

          <div className="aura-hero__bottle">
            <Image
              src={HERO_BOTTLE}
              alt="Naseer amber fragrance bottle displayed on a dark podium"
              fill
              sizes="(min-width: 1024px) 32vw, 90vw"
              preload
            />
          </div>
          <span className="aura-hero__scene-caption">NASEER PERFUMES <i /> FRAGRANCE NO. 01</span>
        </div>

        <aside className="aura-hero__right" key={`${activeSlide.id}-details`}>
          <p className="aura-hero__description">{activeSlide.copy}</p>
          <div className="aura-hero__stat" aria-label={`${activeSlide.statValue} ${activeSlide.statLabel}`}>
            <span className="aura-hero__stat-top">
              <span>{activeSlide.id === "ethereal-essence" ? "Discover" : "A"}</span>
              <strong>{activeSlide.statValue}</strong>
            </span>
            <span className="aura-hero__stat-label">{activeSlide.statLabel}</span>
          </div>
        </aside>
      </div>

      <div className="aura-hero__slide-indicator" role="group" aria-label="Hero slides">
        {slides.map((slide, index) => {
          const active = index === activeIndex;
          return (
            <button
              key={slide.id}
              type="button"
              className={active ? "is-active" : ""}
              aria-label={`Go to slide ${index + 1}`}
              aria-current={active ? "true" : undefined}
              onClick={() => setActiveIndex(index)}
            />
          );
        })}
      </div>
    </section>
  );
}
