import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

const COPYRIGHT_YEAR = 2026;

export default function Footer() {
  return (
    <footer id="contact" className="site-footer naseer-footer">
      <div className="container-shell">
        <div className="naseer-footer__main">
          <div className="naseer-footer__brand-column">
            <Link href="/" className="naseer-footer__brand" aria-label="Naseer Perfumes home">
              <span>NASEER</span>
              <small>PERFUMES</small>
            </Link>
            <p>
              A world of fragrance. Discover a scent that reflects your own
              sense of style.
            </p>
          </div>

          <div className="naseer-footer__nav-column">
            <span className="naseer-footer__label">EXPLORE</span>
            <nav className="naseer-footer__links" aria-label="Footer navigation">
              <Link href="/">HOME <ArrowUpRight size={12} /></Link>
              <Link href="/#collection">COLLECTION <ArrowUpRight size={12} /></Link>
              <Link href="/#story">OUR STORY <ArrowUpRight size={12} /></Link>
              <Link href="/#contact">CONTACT <ArrowUpRight size={12} /></Link>
            </nav>
          </div>

          <div className="naseer-footer__closing">
            <span>THE ART OF FRAGRANCE</span>
            <span className="naseer-footer__closing-mark">N.</span>
          </div>
        </div>

        <div className="naseer-footer__bottom">
          <span>© {COPYRIGHT_YEAR} NASEER PERFUMES. ALL RIGHTS RESERVED.</span>
          <Link href="/#top" aria-label="Back to top">BACK TO TOP ↑</Link>
        </div>
      </div>
    </footer>
  );
}
