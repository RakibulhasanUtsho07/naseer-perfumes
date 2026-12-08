import Link from "next/link";
import { ArrowUpRight, Camera, CreditCard, Facebook, Instagram, Music2, Wallet } from "lucide-react";

import NewsletterForm from "@/components/layout/NewsletterForm";
import { socialChannels, paymentProviders } from "@/config/brand-channels";

const footerColumns = [
  {
    title: "DISCOVER",
    links: [
      { label: "All collections", href: "/collection" },
      { label: "Our story", href: "/our-story" },
      { label: "Find your scent", href: "/find-your-scent" },
      { label: "The journal", href: "/journal" },
      { label: "Social hub", href: "/social" },
    ],
  },
  {
    title: "THE WORLD",
    links: [
      { label: "Stores", href: "/stores" },
      { label: "Contact", href: "/contact" },
      { label: "Shopping bag", href: "/cart" },
    ],
  },
  {
    title: "CLIENT CARE",
    links: [
      { label: "Shipping", href: "/policies/shipping" },
      { label: "Returns", href: "/policies/returns" },
      { label: "Contact us", href: "/contact" },
    ],
  },
  {
    title: "INFORMATION",
    links: [
      { label: "Privacy", href: "/policies/privacy" },
      { label: "Terms", href: "/policies/terms" },
      { label: "Store information", href: "/stores" },
    ],
  },
];

export default function Footer() {
  return (
    <footer className="naseer-footer" id="footer">
      <div className="container-shell">
        <div className="naseer-footer__top">
          <div className="naseer-footer__brand">
            <Link href="/" className="naseer-footer__logo" aria-label="Naseer Perfumes home">
              NASEER <span>PERFUMES</span>
            </Link>
            <p>A personal fragrance.<br />An expression that is entirely yours.</p>
            <div className="naseer-footer__social">
              <span>FOLLOW THE JOURNEY</span>
              {socialChannels.length ? socialChannels.map((channel) => (
                <a key={channel.href} href={channel.href} target="_blank" rel="noreferrer" aria-label={channel.label}>
                  {channel.label}
                </a>
              )) : (
                <div className="naseer-footer__social-placeholders" aria-label="Social profile links pending confirmation">
                  <span aria-label="Instagram link pending" title="Instagram link pending"><Instagram size={15} /></span>
                  <span aria-label="Facebook link pending" title="Facebook link pending"><Facebook size={15} /></span>
                  <span aria-label="Visual journal link pending" title="Visual journal link pending"><Camera size={15} /></span>
                  <span aria-label="Short video channel link pending" title="Short video channel link pending"><Music2 size={15} /></span>
                </div>
              )}
            </div>
          </div>

          <nav className="naseer-footer__links" aria-label="Footer navigation">
            {footerColumns.map((column) => (
              <div className="naseer-footer__column" key={column.title}>
                <h3>{column.title}</h3>
                {column.links.map((link) => (
                  <Link key={link.href + link.label} href={link.href}>
                    {link.label} <ArrowUpRight size={12} />
                  </Link>
                ))}
              </div>
            ))}
          </nav>

          <div className="naseer-footer__newsletter">
            <NewsletterForm />
            <div className="naseer-footer__payments">
              <span>PAYMENT</span>
              {paymentProviders.length ? (
                paymentProviders.map((provider) => <span className="naseer-footer__payment-mark" key={provider}>{provider}</span>)
              ) : (
                <span className="naseer-footer__payment-placeholder">
                  <CreditCard size={18} /><Wallet size={18} /> METHODS TO BE CONFIRMED
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="naseer-footer__wordmark" aria-hidden="true">NASEER</div>
        <div className="naseer-footer__bottom">
          <span>© 2026 NASEER PERFUMES. ALL RIGHTS RESERVED.</span>
          <span>EST. 2026 · A PERSONAL FRAGRANCE</span>
          <Link href="/#top">BACK TO TOP ↑</Link>
        </div>
      </div>
    </footer>
  );
}
