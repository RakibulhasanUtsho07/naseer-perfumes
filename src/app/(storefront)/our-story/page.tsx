import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import ScrollReveal from "@/components/motion/ScrollReveal";
import ParallaxImage from "@/components/motion/ParallaxImage";
import { products } from "@/data/products";

export const metadata: Metadata = {
  title: "Our Story",
  description: "The point of view behind Naseer Perfumes — a personal fragrance.",
};

const chapters = [
  { number: "01", title: "The beginning", eyebrow: "OUR FOUNDATION", placeholder: "[FILL: Founder narrative, brand origin and the reason Naseer Perfumes was created.]" },
  { number: "02", title: "The inspiration", eyebrow: "A PERSONAL POINT OF VIEW", placeholder: "[FILL: Approved inspiration, creative direction and brand philosophy.]" },
  { number: "03", title: "The ingredients", eyebrow: "THE MATERIALS", placeholder: "[FILL: Confirmed ingredient list, sourcing and supplier disclosures. Do not publish unverified origin claims.]" },
  { number: "04", title: "The craft", eyebrow: "THE MAKING", placeholder: "[FILL: Verified formulation, production, quality and craftsmanship details.]" },
];

export default function OurStoryPage() {
  const heroImage = products[0]?.images[0];
  const detailImage = products[2]?.images[0];

  return (
    <main className="our-story-page">
      <section className="story-hero">
        {heroImage ? <Image src={heroImage.src} alt={heroImage.alt} fill priority sizes="100vw" className="story-hero__image" /> : null}
        <span className="story-hero__veil" aria-hidden="true" />
        <div className="container-shell story-hero__content">
          <span className="naseer-cinema-kicker"><span aria-hidden="true" />NASEER PERFUMES · EST. 2026</span>
          <h1>A personal<br /><em>fragrance.</em></h1>
          <p>A scent can be a quiet expression of who you are. The story of Naseer is being written with that thought at its centre.</p>
          <span className="story-hero__signature">A PERSONAL FRAGRANCE</span>
        </div>
      </section>

      <section className="story-introduction">
        <div className="container-shell">
          <ScrollReveal className="story-introduction__grid">
            <span className="story-introduction__index">THE NASEER POINT OF VIEW / 01</span>
            <div>
              <span className="story-eyebrow">MORE THAN A SCENT</span>
              <h2>Some things are<br />felt before they’re <em>said.</em></h2>
              <p>Naseer Perfumes explores fragrance as a form of personal expression. Our three collection concepts — Warm & Amber, Fresh & Aquatic, and Floral & Woody — are the beginning of that exploration.</p>
              <p className="story-placeholder">[FILL: Add the approved founder story and the brand’s personal motivation.]</p>
              <Link href="/collection" className="story-text-link">EXPLORE THE COLLECTION <ArrowUpRight size={15} /></Link>
            </div>
          </ScrollReveal>
        </div>
      </section>

      <section className="story-chapters" aria-labelledby="story-chapters-title">
        <div className="container-shell">
          <ScrollReveal className="story-chapters__heading">
            <span className="story-eyebrow">WHAT SHAPES US</span>
            <h2 id="story-chapters-title">The details behind<br /><em>the expression.</em></h2>
          </ScrollReveal>
          <div className="story-chapters__grid">
            {chapters.map((chapter) => (
              <ScrollReveal key={chapter.number} className="story-chapters__reveal" delay={Number(chapter.number) * 0.035}>
                <article>
                  <span>{chapter.number} / {chapter.eyebrow}</span>
                  <h3>{chapter.title}</h3>
                  <p>{chapter.placeholder}</p>
                </article>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      <section className="story-image-band">
        {detailImage ? <ParallaxImage src={detailImage.src} alt={detailImage.alt} sizes="100vw" className="story-image-band__parallax" imageClassName="story-image-band__image" /> : null}
        <span aria-hidden="true" />
        <div className="story-image-band__caption">
          <span>THREE COLLECTIONS</span>
          <strong>One personal point of view.</strong>
        </div>
      </section>

      <section className="story-closing">
        <ScrollReveal className="container-shell">
          <span className="story-eyebrow">YOUR STORY, YOUR SCENT</span>
          <h2>Find the one<br />that feels like <em>you.</em></h2>
          <div>
            <Link href="/find-your-scent" className="gold-button">FIND YOUR SCENT <ArrowUpRight size={15} /></Link>
            <Link href="/contact" className="story-text-link">SPEAK WITH NASEER <ArrowUpRight size={15} /></Link>
          </div>
        </ScrollReveal>
      </section>
    </main>
  );
}
