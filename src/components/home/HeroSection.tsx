import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export default function HeroSection() {
  return (
    <section className="hero-section">
      <div className="container-shell hero-layout">
        <div className="hero-copy">
          <span className="section-kicker">The art of fragrance</span>

          <h1 className="hero-title">
            A scent that feels
            <br />
            unmistakably <em>yours.</em>
          </h1>

          <p className="hero-description">
            Explore the Naseer Perfumes collection: three fragrance concepts,
            each with a distinct point of view and room for your own signature.
          </p>

          <div className="hero-actions">
            <Link href="#collection" className="gold-button">
              Explore Collection
              <ArrowUpRight size={16} />
            </Link>

            <Link href="#story" className="outline-button">
              Discover the Story
            </Link>
          </div>
        </div>

        <div className="hero-product-stage">
          <span className="hero-image-index">COLLECTION / 01</span>
          <Link
            href="/products/fragrance-concept-01"
            className="hero-product-image"
            aria-label="Explore Fragrance Concept 01"
          >
            <Image
              src="/images/products/amber/front.webp"
              alt="Naseer Perfumes Fragrance Concept 01 bottle"
              fill
              sizes="(max-width: 760px) 100vw, 52vw"
              preload
            />
          </Link>
          <span className="hero-image-caption">Fragrance Concept 01 · Warm &amp; Amber</span>
        </div>
      </div>
    </section>
  );
}
