"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, MoveDown } from "lucide-react";

const HERO_STAGE = "/images/hero/naseer-cinematic-stage.webp";
const HERO_BOTTLE = "/images/products/amber/hero-bottle.svg";

export default function HeroSection() {
  return (
    <section className="aura-hero" aria-labelledby="hero-title">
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

      <div className="aura-hero__ambient" aria-hidden="true">
        <span className="aura-hero__particle aura-hero__particle--one" />
        <span className="aura-hero__particle aura-hero__particle--two" />
        <span className="aura-hero__particle aura-hero__particle--three" />
        <span className="aura-hero__particle aura-hero__particle--four" />
        <span className="aura-hero__particle aura-hero__particle--five" />
        <span className="aura-hero__particle aura-hero__particle--six" />
      </div>

      <div className="aura-hero__grid">
        <div className="aura-hero__left">
          <div className="aura-hero__copy">
            <p className="aura-hero__eyebrow">
              <span className="aura-hero__eyebrow-rule" aria-hidden="true" />
              Exquisite Collection
            </p>
            <h1 id="hero-title">
              <span>Ethereal</span>
              <span>Essence</span>
            </h1>
            <p className="aura-hero__micro-copy">A world of fragrance, made personal.</p>
            <Link href="/collection" className="aura-hero__explore">
              <span>Explore collection</span>
              <ArrowUpRight size={17} strokeWidth={1.7} />
            </Link>
          </div>
        </div>

        <div className="aura-hero__scene" aria-label="Naseer amber fragrance bottle on a cinematic display">
          <Image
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
              priority
            />
          </div>
          <span className="aura-hero__scene-index" aria-hidden="true">N° 01 <i /> WARM & AMBER</span>
        </div>

        <aside className="aura-hero__right">
          <span className="aura-hero__right-kicker">THE NASEER EXPERIENCE</span>
          <p className="aura-hero__description">
            Step into a world where fragrance meets fantasy. At Naseer, every scent tells a story. Explore three fragrance directions and discover an expression that feels uniquely yours.
          </p>
          <div className="aura-hero__stat">
            <span className="aura-hero__stat-top">
              <span>Discover</span>
              <strong>03</strong>
            </span>
            <span className="aura-hero__stat-label">fragrance directions</span>
          </div>
        </aside>
      </div>

      <div className="aura-hero__scroll-cue" aria-hidden="true">
        <span>SCROLL TO DISCOVER</span>
        <MoveDown size={14} strokeWidth={1.3} />
      </div>
    </section>
  );
}
