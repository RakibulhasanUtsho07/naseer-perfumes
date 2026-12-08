import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export default function BrandStory() {
  return (
    <section id="story" className="story-section naseer-story section-padding">
      <div className="container-shell naseer-story__layout">
        <div className="naseer-story__visual">
          <div className="naseer-story__image">
            <Image
              src="/images/products/floral-woody/angle-45.webp"
              alt="Naseer Perfumes Floral and Woody collection"
              fill
              sizes="(max-width: 760px) 100vw, 54vw"
            />
          </div>
          <div className="naseer-story__visual-top">
            <span>THE NASEER EXPERIENCE</span>
            <span>NASEER PERFUMES</span>
          </div>
          <div className="naseer-story__visual-bottom">
            <span>03</span>
            <span>FLORAL / WOODY</span>
          </div>
          <span className="naseer-story__visual-frame" aria-hidden="true" />
        </div>

        <div className="naseer-story__copy">
          <span className="naseer-editorial-kicker">
            <span aria-hidden="true" />
            A PERSONAL EXPRESSION
          </span>
          <p className="naseer-story__overline">MORE THAN A BOTTLE</p>
          <h2 className="naseer-story__title">
            A scent becomes
            <br />
            part of your <em>story.</em>
          </h2>
          <p className="naseer-story__description">
            Fragrance is an expression without words. It can set a mood, bring a
            memory closer, and become a signature that feels entirely your own.
            Explore the world of Naseer through three distinct fragrance
            directions.
          </p>

          <div className="naseer-story__families" aria-label="Fragrance families">
            <span>WARM & AMBER</span>
            <span>FRESH & AQUATIC</span>
            <span>FLORAL & WOODY</span>
          </div>

          <Link href="/#collection" className="naseer-story__link">
            EXPLORE THE COLLECTION
            <span><ArrowUpRight size={16} /></span>
          </Link>
          <span className="naseer-story__signature">NASEER PERFUMES</span>
        </div>
      </div>
    </section>
  );
}
