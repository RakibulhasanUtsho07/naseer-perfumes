import ScrollReveal from "@/components/motion/ScrollReveal";
import ParallaxImage from "@/components/motion/ParallaxImage";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { products } from "@/data/products";

const storyProduct = products.find((product) => product.mood === "floral-woody");

export default function BrandStory() {
  const storyImage = storyProduct?.images[0];
  if (!storyProduct || !storyImage) return null;

  return (
    <section id="story" className="naseer-story-scene" aria-labelledby="naseer-story-title">
      <ParallaxImage
        src={storyImage.src}
        alt={storyImage.alt}
        sizes="100vw"
        className="naseer-story-scene__parallax"
        imageClassName="naseer-story-scene__image"
      />
      <span className="naseer-story-scene__veil" aria-hidden="true" />
      <span className="naseer-story-scene__frame" aria-hidden="true" />

      <div className="container-shell naseer-story-scene__inner">
        <div className="naseer-story-scene__topline">
          <span>THE NASEER EXPERIENCE</span>
          <span>AN EXPRESSION WITHOUT WORDS</span>
        </div>

        <ScrollReveal className="naseer-story-scene__copy">
          <span className="naseer-cinema-kicker"><span aria-hidden="true" />A PERSONAL EXPRESSION</span>
          <p className="naseer-story-scene__overline">MORE THAN A BOTTLE</p>
          <h2 id="naseer-story-title">Fragrance is the art<br />of being <em>remembered.</em></h2>
          <p className="naseer-story-scene__description">
            A scent can shape a moment, bring a memory closer, and become part of your own story.
          </p>
          <Link href="/our-story" className="naseer-story-scene__link">
            DISCOVER OUR STORY <span><ArrowUpRight size={17} /></span>
          </Link>
        </ScrollReveal>

        <ScrollReveal className="naseer-story-scene__bottomline">
          <span>WARM & AMBER&nbsp; / &nbsp;FRESH & AQUATIC&nbsp; / &nbsp;FLORAL & WOODY</span>
          <span>NASEER PERFUMES · EST. 2026</span>
        </ScrollReveal>
      </div>
    </section>
  );
}
