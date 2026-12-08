"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, Menu, Search, UserRound, X } from "lucide-react";

import CartNavLink from "@/components/cart/CartNavLink";

const navigation = [
  { label: "SHOP CATALOG", href: "/#collection" },
  { label: "SHOP COLLECTIONS", href: "/#collection" },
  { label: "SOCIAL HUB", href: "/#story" },
  { label: "OUR STORES", href: "/#contact" },
  { label: "BLOG", href: "/#story" },
  { label: "OUR STORY", href: "/#story", accessibleName: "Our Story" },
  { label: "CONTACT US", href: "/#contact" },
];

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
      <div className="announcement-bar">
        WELCOME TO NASEER - DISCOVER OUR WORLD
      </div>

      <div className="navbar-top container-shell">
        <Link href="/#collection" className="header-search" aria-label="Search fragrances">
          <Search size={12} strokeWidth={1.7} />
          <span>Search</span>
        </Link>

        <Link href="/" className="brand-logo brand-logo--center" onClick={closeMenu}>
          <span className="brand-lockup">
            <span className="brand-word">NASEER</span>
            <span className="brand-mark" aria-hidden="true">❧</span>
          </span>
          <span className="brand-sub">PERFUMES</span>
        </Link>

        <div className="header-actions">
          <span className="header-account" aria-hidden="true">
            <UserRound size={15} strokeWidth={1.5} />
          </span>
          <CartNavLink />
          <span className="region-selector" aria-label="Global region">
            GLOBAL <ChevronDown size={10} />
          </span>
        </div>

        <button
          type="button"
          className="mobile-menu-button"
          aria-label={menuOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={menuOpen}
          aria-controls="mobile-navigation"
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
      </div>

      <nav className="desktop-nav" aria-label="Main navigation">
        {navigation.map((item) => (
          <Link key={item.label} href={item.href} aria-label={item.accessibleName}>
            {item.label}
          </Link>
        ))}
      </nav>

      <nav
        id="mobile-navigation"
        className={menuOpen ? "mobile-nav mobile-nav--open" : "mobile-nav"}
        aria-label="Mobile navigation"
        aria-hidden={!menuOpen}
      >
        {navigation.map((item) => (
          <Link
            key={item.label}
            href={item.href}
            aria-label={item.accessibleName}
            onClick={closeMenu}
          >
            {item.label}
          </Link>
        ))}
        <CartNavLink onNavigate={closeMenu} />
      </nav>
    </header>
  );
}
