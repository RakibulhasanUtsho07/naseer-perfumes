import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

const COPYRIGHT_YEAR = 2026;

const footerGroups = [
  {
    title: "EXPLORE",
    links: [
      { label: "Collection", href: "/collection" },
      { label: "Our Story", href: "/our-story" },
      { label: "Journal", href: "/journal" },
    ],
  },
  {
    title: "ASSISTANCE",
    links: [
      { label: "Stores", href: "/stores" },
      { label: "Contact", href: "/contact" },
      { label: "Shopping Bag", href: "/cart" },
    ],
  },
];

export default function Footer() {
  return (
    <footer className="site-footer naseer-footer-scene">
      <div className="container-shell">
        <div className="naseer-footer-scene__top">
          <div className="naseer-footer-scene__brand-column">
            <Link href="/" className="naseer-footer-scene__brand" aria-label="Naseer Perfumes home">
              <span>NASEER</span>
              <small>PERFUMES</small>
            </Link>
            <p>A personal fragrance. An expression that is entirely yours.</p>
          </div>

          <div className="naseer-footer-scene__navigation">
            {footerGroups.map((group) => (
              <div key={group.title} className="footer-link-group">
                <span>{group.title}</span>
                <nav aria-label={`${group.title.toLowerCase()} footer links`}>
                  {group.links.map((link) => (
                    <Link key={link.href} href={link.href}>
                      {link.label.toUpperCase()} <ArrowUpRight size={13} />
                    </Link>
                  ))}
                </nav>
              </div>
            ))}
          </div>

          <div className="naseer-footer-scene__closing">
            <span>THE ART OF FRAGRANCE</span>
            <span>MAKE EVERY MOMENT YOURS.</span>
          </div>
        </div>

        <div className="naseer-footer-scene__wordmark" aria-hidden="true">NASEER</div>

        <div className="naseer-footer-scene__bottom">
          <span>© {COPYRIGHT_YEAR} NASEER PERFUMES. ALL RIGHTS RESERVED.</span>
          <span>EST. 2026 · A PERSONAL FRAGRANCE</span>
          <Link href="/#top" aria-label="Back to top">BACK TO TOP ↑</Link>
        </div>
      </div>
    </footer>
  );
}
