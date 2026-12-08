import Image from "next/image";
import Link from "next/link";

import { products } from "@/data/products";

const heroProduct = products[0];

export default function HeroSection() {
  if (!heroProduct) return null;

  return (
    <section className="cinematic-hero" aria-labelledby="cinematic-hero-title">
      <div className="cinematic-hero__bottle-stage" aria-hidden="true">
        <Link
          href={`/products/${heroProduct.slug}`}
          className="cinematic-hero__bottle"
          aria-label={`Explore ${heroProduct.name}`}
          tabIndex={-1}
        >
          <Image
            src="/images/products/amber/front.webp"
            alt=""
            fill
            preload
            sizes="(max-width: 760px) 38vw, 220px"
            style={{
              objectFit: "contain",
              mixBlendMode: "multiply",
              filter: "drop-shadow(0 22px 22px rgba(0, 0, 0, 0.55))",
            }}
          />
        </Link>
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
