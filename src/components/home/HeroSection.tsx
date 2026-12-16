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
            <div className="aura-hero__actions">
              <Link href="/collection" className="aura-hero__explore">
                <span>Explore collection</span>
                <ArrowUpRight size={17} strokeWidth={1.7} />
              </Link>
              <Link href="/find-your-scent" className="aura-hero__secondary-link">
                Find your scent
                <span aria-hidden="true">↗</span>
              </Link>
            </div>
          </div>
        </div>

        <div className="aura-hero__scene" aria-label="Naseer amber fragrance bottle on a cinematic display">
          <div className="aura-hero__scene-atmosphere" aria-hidden="true">
            <span className="aura-hero__orbit aura-hero__orbit--outer" />
            <span className="aura-hero__orbit aura-hero__orbit--inner" />
            <span className="aura-hero__orbit-glint" />
            <span className="aura-hero__light-beam" />
          </div>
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
          <span className="aura-hero__scene-index" aria-hidden="true">
            <span className="aura-hero__scene-index-number">N° 01</span>
            <i />
            <span>WARM & AMBER</span>
          </span>
        </div>

        <aside className="aura-hero__right">
          <span className="aura-hero__right-kicker">THE NASEER EXPERIENCE</span>
          <p className="aura-hero__description">
            A fragrance is more than a note. It is a feeling that lingers long after the moment has passed. Discover three expressive directions and find the character that feels like yours.
          </p>
          <Link href="/find-your-scent" className="aura-hero__right-link">
            Begin your discovery
            <ArrowUpRight size={15} strokeWidth={1.5} />
          </Link>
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
