import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export default function BrandStory() {
  return (
    <section id="story" className="story-section naseer-story-scene" aria-labelledby="naseer-story-title">
      <Image
        src="/images/products/floral-woody/front.webp"
        alt="Naseer Perfumes Floral and Woody collection arranged with flowers"
        fill
        sizes="100vw"
        className="naseer-story-scene__image"
      />
      <span className="naseer-story-scene__veil" aria-hidden="true" />
      <span className="naseer-story-scene__frame" aria-hidden="true" />

      <div className="container-shell naseer-story-scene__inner">
        <div className="naseer-story-scene__topline">
          <span>THE NASEER EXPERIENCE</span>
          <span>AN EXPRESSION WITHOUT WORDS</span>
        </div>

        <div className="naseer-story-scene__copy">
          <span className="naseer-cinema-kicker"><span aria-hidden="true" />A PERSONAL EXPRESSION</span>
          <p className="naseer-story-scene__overline">MORE THAN A BOTTLE</p>
          <h2 id="naseer-story-title">Fragrance is the art<br />of being <em>remembered.</em></h2>
          <p className="naseer-story-scene__description">
            A scent can shape a moment, bring a memory closer, and become part of your own story. Discover three distinct fragrance worlds from Naseer Perfumes.
          </p>
          <Link href="/#collection" className="naseer-story-scene__link">
            DISCOVER THE COLLECTION
            <span><ArrowUpRight size={17} /></span>
          </Link>
        </div>

        <div className="naseer-story-scene__bottomline">
          <span>WARM & AMBER&nbsp; / &nbsp;FRESH & AQUATIC&nbsp; / &nbsp;FLORAL & WOODY</span>
          <span>NASEER PERFUMES · 03 FRAGRANCE WORLDS</span>
        </div>
      </div>
    </section>
  );
}
