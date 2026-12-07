
"use client";

import { useRef } from "react";
import dynamic from "next/dynamic";

import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from "framer-motion";

const ScrollStoryScene = dynamic(
  () => import("@/components/3d/ScrollStoryScene"),
  {
    ssr: false,
    loading: () => (
      <div className="scroll-story-fallback">
        Preparing the fragrance experience...
      </div>
    ),
  }
);

export default function ScrollStorySection() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const reducedMotion = Boolean(useReducedMotion());

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"],
  });

  // Chapter 01
  const beginningOpacity = useTransform(
    scrollYProgress,
    [0, 0.2, 0.36],
    [1, 1, 0]
  );

  const beginningY = useTransform(
    scrollYProgress,
    [0, 0.36],
    [0, -25]
  );

  // Chapter 02
  const fragranceOpacity = useTransform(
    scrollYProgress,
    [0.25, 0.43, 0.68],
    [0, 1, 0]
  );

  const fragranceY = useTransform(
    scrollYProgress,
    [0.25, 0.43, 0.68],
    [25, 0, -25]
  );

  // Chapter 03
  const signatureOpacity = useTransform(
    scrollYProgress,
    [0.62, 0.8, 1],
    [0, 1, 1]
  );

  const signatureY = useTransform(
    scrollYProgress,
    [0.62, 0.8],
    [25, 0]
  );

  return (
    <section
      ref={sectionRef}
      className="scroll-story-section"
      aria-label="Naseer Perfumes fragrance story"
    >
      <div className="scroll-story-sticky">

        <div className="container-shell scroll-story-inner">

          {/* Story text */}
          <div className="scroll-story-copy">

            <motion.div
              className="scroll-story-panel"
              style={{
                opacity: beginningOpacity,
                y: beginningY,
              }}
            >
              <span className="section-kicker">
                01 — The Beginning
              </span>

              <h2>
                Every Scent
                <br />
                Has a <em>Beginning.</em>
              </h2>

              <p>
                A fragrance is more than a scent.
                It begins with an impression and
                becomes a part of your identity.
              </p>
            </motion.div>

            <motion.div
              className="scroll-story-panel"
              style={{
                opacity: fragranceOpacity,
                y: fragranceY,
              }}
            >
              <span className="section-kicker">
                02 — The Fragrance
              </span>

              <h2>
                Layers of
                <br />
                <em>Expression.</em>
              </h2>

              <p>
                Discover the character of fragrance
                through its opening, heart and lasting
                base notes.
              </p>

              <div className="fragrance-note-list">
                <span>TOP NOTES</span>
                <span>HEART NOTES</span>
                <span>BASE NOTES</span>
              </div>
            </motion.div>

            <motion.div
              className="scroll-story-panel"
              style={{
                opacity: signatureOpacity,
                y: signatureY,
              }}
            >
              <span className="section-kicker">
                03 — The Signature
              </span>

              <h2>
                Make It
                <br />
                <em>Unmistakably Yours.</em>
              </h2>

              <p>
                Find a fragrance that reflects your
                personal expression. Discover your
                signature with Naseer Perfumes.
              </p>

              <a
                href="#collection"
                className="gold-button"
              >
                Explore Collection
              </a>
            </motion.div>

          </div>

          {/* Scroll-controlled 3D bottle */}
          <div className="scroll-story-visual">
            <div
              className="scroll-story-halo"
              aria-hidden="true"
            />

            <ScrollStoryScene
              progress={scrollYProgress}
              reducedMotion={reducedMotion}
            />

            <span className="scroll-story-visual-label">
              NASEER PERFUMES
            </span>
          </div>

        </div>

        {/* Scroll progress indicator */}
        <div className="scroll-story-progress-track">
          <motion.div
            className="scroll-story-progress-bar"
            style={{
              scaleX: scrollYProgress,
            }}
          />
        </div>

        <div className="scroll-story-scroll-hint">
          SCROLL TO DISCOVER
        </div>

      </div>
    </section>
  );
}
