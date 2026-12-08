import Image from "next/image";
import Link from "next/link";

import { products } from "@/data/products";

const heroProduct = products[2];

export default function HeroSection() {
  if (!heroProduct) return null;

  return (
    <section className="cinematic-hero" aria-labelledby="cinematic-hero-title">
      <div className="cinematic-hero__bottle-stage">
        <div className="cinematic-hero__bottle-wrap">
          <Link
            href={`/products/${heroProduct.slug}`}
            className="cinematic-hero__bottle"
            aria-label={`Explore ${heroProduct.name}`}
          >
            <Image
              src="/images/hero/naseer-woody-bottle.webp"
              alt="Naseer Perfumes Woody Collection bottle"
              fill
              preload
              sizes="(max-width: 760px) 42vw, 205px"
              style={{
                objectFit: "contain",
                filter: "drop-shadow(0 22px 22px rgba(0, 0, 0, 0.55))",
                transform: "scaleX(0.72)",
              }}
            />
          </Link>
        </div>
      </div>

      <div className="cinematic-hero__copy">
        <p className="cinematic-hero__eyebrow">NEW LAUNCH</p>
        <h1 id="cinematic-hero-title" className="cinematic-hero__title">
          {heroProduct.name}
        </h1>
        <Link
          href={`/products/${heroProduct.slug}`}
          className="cinematic-hero__button"
        >
          SHOP NOW
        </Link>
      </div>
    </section>
  );
}
