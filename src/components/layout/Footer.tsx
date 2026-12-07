
import Link from "next/link";

const COPYRIGHT_YEAR = 2026;

export default function Footer() {
  return (
    <footer id="contact" className="site-footer">
      <div className="container-shell">
        <div className="footer-main">
          <div>
            <Link href="/" className="brand-logo">
              NASEER
              <span>PERFUMES</span>
            </Link>

            <p className="footer-description">
              Discover a fragrance that feels unmistakably yours.
              Welcome to the world of Naseer Perfumes.
            </p>
          </div>

          <nav
            className="footer-links"
            aria-label="Footer navigation"
          >
            <Link href="/">Home</Link>
            <Link href="#collection">Collection</Link>
            <Link href="#story">Our Story</Link>
            <Link href="#contact">Contact</Link>
          </nav>
        </div>

        <div className="footer-bottom">
          © {COPYRIGHT_YEAR} NASEER PERFUMES. ALL RIGHTS RESERVED.
        </div>
      </div>
    </footer>
  );
}
