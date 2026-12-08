import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

const COPYRIGHT_YEAR = 2026;

export default function Footer() {
  return (
    <footer id="contact" className="site-footer naseer-footer-scene">
      <div className="container-shell">
        <div className="naseer-footer-scene__top">
          <div className="naseer-footer-scene__brand-column">
            <Link href="/" className="naseer-footer-scene__brand" aria-label="Naseer Perfumes home">
              <span>NASEER</span>
              <small>PERFUMES</small>
            </Link>
            <p>A world of fragrance. Discover a scent that reflects your own sense of style.</p>
          </div>

          <div className="naseer-footer-scene__navigation">
            <span>EXPLORE</span>
            <nav aria-label="Footer navigation">
              <Link href="/">HOME <ArrowUpRight size={13} /></Link>
              <Link href="/#collection">COLLECTION <ArrowUpRight size={13} /></Link>
              <Link href="/#story">OUR STORY <ArrowUpRight size={13} /></Link>
              <Link href="/#contact">CONTACT <ArrowUpRight size={13} /></Link>
            </nav>
          </div>

          <div className="naseer-footer-scene__closing">
            <span>THE ART OF FRAGRANCE</span>
            <span>MAKE EVERY MOMENT YOURS.</span>
          </div>
        </div>

        <div className="naseer-footer-scene__wordmark" aria-hidden="true">NASEER</div>

        <div className="naseer-footer-scene__bottom">
          <span>© {COPYRIGHT_YEAR} NASEER PERFUMES. ALL RIGHTS RESERVED.</span>
          <span>CRAFTED TO BE REMEMBERED</span>
          <Link href="/#top" aria-label="Back to top">BACK TO TOP ↑</Link>
        </div>
      </div>
    </footer>
  );
}
