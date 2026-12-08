import ScrollReveal from "@/components/motion/ScrollReveal";
import ParallaxImage from "@/components/motion/ParallaxImage";
import Link from "next/link";
import { ArrowUpRight, Gift, FlaskConical } from "lucide-react";

import { discoverySetConfig, giftingConfig } from "@/config/storefront";
import { products } from "@/data/products";

export default function DiscoveryGiftSection() {
  if (!discoverySetConfig.visible && !giftingConfig.visible) return null;
  const featureImage = products[1]?.images[0];

  return (
    <section className="naseer-discovery-gifting" aria-labelledby="discovery-gifting-heading">
      <div className="container-shell">
        <ScrollReveal className="naseer-discovery-gifting__heading">
          <span className="naseer-cinema-kicker"><span aria-hidden="true" />A MORE PERSONAL WAY TO DISCOVER</span>
          <h2 id="discovery-gifting-heading">Small moments.<br /><em>Meaningful gestures.</em></h2>
        </ScrollReveal>

        <div className="naseer-discovery-gifting__grid">
          {discoverySetConfig.visible && (
            <article className="naseer-discovery-card">
              <div className="naseer-discovery-card__visual">
                {featureImage ? <ParallaxImage src={featureImage.src} alt={featureImage.alt} sizes="(max-width: 760px) 90vw, 45vw" fit="contain" className="naseer-discovery-card__parallax" /> : null}
                <span>THE DISCOVERY SET</span>
                <FlaskConical size={20} aria-hidden="true" />
              </div>
              <div className="naseer-discovery-card__copy">
                <span>THE FIRST ENCOUNTER</span>
                <h3>Discover, at your own pace.</h3>
                <p>Planned sampler formats: {discoverySetConfig.formatsMl.map((size) => `${size}ml`).join(" / ")}. Availability and pricing are not confirmed.</p>
                <small>{discoverySetConfig.note}</small>
                <Link href="/contact">ASK ABOUT THE DISCOVERY SET <ArrowUpRight size={14} /></Link>
              </div>
            </article>
          )}

          {giftingConfig.visible && (
            <article className="naseer-gifting-card">
              <div className="naseer-gifting-card__symbol"><Gift size={34} strokeWidth={1.1} /></div>
              <div className="naseer-gifting-card__copy">
                <span>THE ART OF GIVING</span>
                <h3>A fragrance, thoughtfully given.</h3>
                <p>Gift wrap and a personal message card are planned options. Availability, presentation and any additional cost remain to be confirmed.</p>
                <small>{giftingConfig.note}</small>
                <Link href="/contact">GIFTING ENQUIRIES <ArrowUpRight size={14} /></Link>
              </div>
              <span className="naseer-gifting-card__ornament" aria-hidden="true">N.</span>
            </article>
          )}
        </div>
      </div>
    </section>
  );
}
