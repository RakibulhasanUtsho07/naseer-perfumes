import ScrollReveal from "@/components/motion/ScrollReveal";
import ParallaxImage from "@/components/motion/ParallaxImage";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { products } from "@/data/products";

const aquaticProduct = products.find((product) => product.mood === "aquatic");
const aquaticImage = aquaticProduct?.images.find((image) => image.view === "angle-45");

export default function SignatureCTA() {
  if (!aquaticProduct || !aquaticImage) return null;

  return (
    <section className="naseer-signature-moment" aria-labelledby="signature-cta-title">
      <ScrollReveal className="naseer-signature-moment__copy">
        <span className="naseer-cinema-kicker"><span aria-hidden="true" />YOUR NEXT SIGNATURE</span>
        <p className="naseer-signature-moment__overline">MAKE IT YOURS</p>
        <h2 id="signature-cta-title">Leave a trace<br /><em>worth remembering.</em></h2>
        <p className="naseer-signature-moment__description">
          Find the fragrance that feels like you. Explore the world of Naseer.
        </p>
        <div className="naseer-signature-moment__actions">
          <Link href="/collection" className="naseer-signature-moment__button">
            EXPLORE COLLECTION <ArrowUpRight size={17} />
          </Link>
          <Link href="/find-your-scent" className="signature-quiz-link">FIND YOUR SCENT <ArrowUpRight size={14} /></Link>
        </div>
        <span className="naseer-signature-moment__index">N° 01 — N° 03</span>
      </ScrollReveal>

      <div className="naseer-signature-moment__visual">
        <ParallaxImage
          src={aquaticImage.src}
          alt={aquaticImage.alt}
          sizes="(max-width: 760px) 100vw, 54vw"
          className="naseer-signature-moment__parallax"
          imageClassName="naseer-signature-moment__image"
        />
        <span className="naseer-signature-moment__visual-veil" aria-hidden="true" />
        <span className="naseer-signature-moment__visual-label">FRESH & AQUATIC / 02</span>
      </div>
    </section>
  );
}
