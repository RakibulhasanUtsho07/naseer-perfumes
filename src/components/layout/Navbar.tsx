"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu, X, ArrowUpRight } from "lucide-react";

import CartNavLink from "@/components/cart/CartNavLink";

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  return (
    <header
      className="site-header"
      onKeyDown={(event) => {
        if (event.key === "Escape") closeMenu();
      }}
    >
      <div className="container-shell navbar-inner">
        <Link href="/" className="brand-logo" onClick={closeMenu}>
          NASEER
          <span>PERFUMES</span>
        </Link>

        <nav className="desktop-nav" aria-label="Main navigation">
          <Link href="/">Home</Link>
          <Link href="/#collection">Collection</Link>
          <Link href="/#story">Our Story</Link>
          <Link href="/#contact">Contact</Link>
          <CartNavLink />
        </nav>

        <Link href="/#collection" className="gold-button nav-cta">
          Explore
          <ArrowUpRight size={15} />
        </Link>

        <button
          type="button"
          className="mobile-menu-button"
          aria-label={menuOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={menuOpen}
          aria-controls="mobile-navigation"
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X size={23} /> : <Menu size={23} />}
        </button>
      </div>

      <nav
        id="mobile-navigation"
        className={menuOpen ? "mobile-nav mobile-nav--open" : "mobile-nav"}
        aria-label="Mobile navigation"
        aria-hidden={!menuOpen}
      >
        <Link href="/" onClick={closeMenu}>Home</Link>
        <Link href="/#collection" onClick={closeMenu}>Collection</Link>
        <Link href="/#story" onClick={closeMenu}>Our Story</Link>
        <Link href="/#contact" onClick={closeMenu}>Contact</Link>
        <CartNavLink onNavigate={closeMenu} />
      </nav>
    </header>
  );
}
