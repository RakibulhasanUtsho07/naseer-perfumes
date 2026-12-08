import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export default function BrandStory() {
  return (
    <section id="story" className="story-section section-padding">
      <div className="container-shell story-layout">
        <div className="story-visual">
          <div className="story-image">
            <Image
              src="/images/products/floral-woody/angle-45.webp"
              alt="Fragrance Concept 03 product presentation"
              fill
              sizes="(max-width: 760px) 100vw, 48vw"
            />
          </div>
          <span className="story-visual-caption">Naseer Perfumes · The collection</span>
        </div>

        <div className="story-copy">
          <span className="section-kicker">The Naseer experience</span>

          <h2 className="section-title">
            More than a bottle.
            <br />
            A personal <em>signature.</em>
          </h2>

          <p>
            Fragrance is personal. It can set a mood, bring a memory into focus,
            or become part of the way you express yourself. Explore the three
            Naseer Perfumes concepts and find the character that speaks to you.
          </p>

          <Link href="#collection" className="outline-button">
            Find Your Fragrance
            <ArrowUpRight size={15} />
          </Link>
        </div>
      </div>
    </section>
  );
}
