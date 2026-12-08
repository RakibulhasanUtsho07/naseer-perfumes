import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export default function SignatureCTA() {
  return (
    <section className="naseer-signature-cta" aria-labelledby="signature-cta-title">
      <div className="naseer-signature-cta__inner">
        <span className="naseer-editorial-kicker">
          <span aria-hidden="true" />
          YOUR NEXT SIGNATURE
        </span>
        <h2 id="signature-cta-title">
          Leave a little
          <br />
          <em>of you</em> in the air.
        </h2>
        <p>Find the fragrance that feels like yours.</p>
        <Link href="/#collection" className="naseer-signature-cta__button">
          EXPLORE COLLECTION
          <ArrowUpRight size={16} />
        </Link>
        <span className="naseer-signature-cta__mark" aria-hidden="true">N</span>
      </div>
    </section>
  );
}
