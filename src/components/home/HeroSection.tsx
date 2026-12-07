
"use client";

import Link from "next/link";
import dynamic from "next/dynamic";

import {
  motion,
  useReducedMotion,
} from "framer-motion";

import { ArrowUpRight } from "lucide-react";

const Hero3DScene = dynamic(
  () => import("@/components/3d/Hero3DScene"),
  {
    ssr: false,
    loading: () => (
      <div className="hero-3d-loading">
        Preparing your 3D fragrance experience...
      </div>
    ),
  }
);

export default function HeroSection() {
  const shouldReduceMotion = Boolean(useReducedMotion());

  return (
    <section className="hero-section">
      <div className="container-shell hero-layout">

        {/* Hero content */}
        <motion.div
          className="hero-copy"
          initial={
            shouldReduceMotion
              ? false
              : { opacity: 0, y: 30 }
          }
          animate={{
            opacity: 1,
            y: 0,
          }}
          transition={{ duration: 0.8 }}
        >
          <span className="section-kicker">
            The Art of Fragrance
          </span>

          <h1 className="hero-title">
            Discover Your
            <br />
            Signature <em>Scent.</em>
          </h1>

          <p className="hero-description">
            Discover a fragrance that expresses your
            individuality. Explore the world of scent
            with Naseer Perfumes.
          </p>

          <div className="hero-actions">
            <Link href="#collection" className="gold-button">
              Explore Collection
              <ArrowUpRight size={16} />
            </Link>

            <Link href="#story" className="outline-button">
              Discover Our Story
            </Link>
          </div>
        </motion.div>

        {/* Actual 3D scene */}
        <div className="hero-art">
          <div
            className="hero-art__halo"
            aria-hidden="true"
          />

          <div
            className="hero-art__ring"
            aria-hidden="true"
          />

          <Hero3DScene
            reducedMotion={shouldReduceMotion}
          />

          <span className="hero-art__caption">
            Drag to Explore · 3D Fragrance
          </span>
        </div>

      </div>
    </section>
  );
}
