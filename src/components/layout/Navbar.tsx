
"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Menu,
  X,
  ArrowUpRight,
} from "lucide-react";

import CartNavLink from "@/components/cart/CartNavLink";

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);

  const closeMenu = () => {
    setMenuOpen(false);
  };

  return (
    <header className="site-header">
      <div className="container-shell navbar-inner">

        {/* Brand Logo */}
        <Link
          href="/"
          className="brand-logo"
          onClick={closeMenu}
        >
          NASEER
          <span>PERFUMES</span>
        </Link>

        {/* Desktop Navigation */}
        <nav
          className="desktop-nav"
          aria-label="Main navigation"
        >
          <Link href="/" onClick={closeMenu}>
            Home
          </Link>

          <Link href="/#collection" onClick={closeMenu}>
            Collection
          </Link>

          <Link href="/#story" onClick={closeMenu}>
            Our Story
          </Link>

          <Link href="/#contact" onClick={closeMenu}>
            Contact
          </Link>

          {/* Shopping Cart */}
          <CartNavLink />
        </nav>

        {/* Desktop CTA */}
        <Link
          href="/#collection"
          className="gold-button nav-cta"
        >
          Explore
          <ArrowUpRight size={15} />
        </Link>

        {/* Mobile Menu Toggle */}
        <button
          type="button"
          className="mobile-menu-button"
          aria-label={
            menuOpen
              ? "Close navigation"
              : "Open navigation"
          }
          aria-expanded={menuOpen}
          aria-controls="mobile-navigation"
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? (
            <X size={25} />
          ) : (
            <Menu size={25} />
          )}
        </button>
      </div>

      {/* Mobile Navigation */}
      <nav
        id="mobile-navigation"
        className={`mobile-nav ${
          menuOpen ? "mobile-nav--open" : ""
        }`}
        aria-label="Mobile navigation"
      >
        <Link href="/" onClick={closeMenu}>
          Home
        </Link>

        <Link href="/#collection" onClick={closeMenu}>
          Collection
        </Link>

        <Link href="/#story" onClick={closeMenu}>
          Our Story
        </Link>

        <Link href="/#contact" onClick={closeMenu}>
          Contact
        </Link>

        {/* Mobile Shopping Cart */}
        <CartNavLink onNavigate={closeMenu} />

      </nav>
    </header>
  );
}
