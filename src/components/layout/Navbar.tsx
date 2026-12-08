"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Menu, Search, X } from "lucide-react";

import CartNavLink from "@/components/cart/CartNavLink";
import RegionSelector from "@/components/layout/RegionSelector";
import SearchPalette from "@/components/layout/SearchPalette";

const navigation = [
  { label: "COLLECTION", href: "/collection" },
  { label: "OUR STORY", href: "/our-story" },
  { label: "JOURNAL", href: "/journal" },
  { label: "STORES", href: "/stores" },
  { label: "CONTACT", href: "/contact" },
];

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
        setMenuOpen(false);
      }
      if (event.key === "Escape") {
        setSearchOpen(false);
        closeMenu();
      }
    }
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  return (
    <>
      <header
        className="site-header"
        onKeyDown={(event) => {
          if (event.key === "Escape") closeMenu();
        }}
      >
        <div className="announcement-bar">
          WELCOME TO NASEER — A PERSONAL FRAGRANCE
        </div>

        <div className="navbar-top container-shell">
          <button
            type="button"
            className="header-search"
            onClick={() => setSearchOpen(true)}
            aria-label="Search fragrances"
            aria-haspopup="dialog"
          >
            <Search size={14} strokeWidth={1.7} />
            <span>Search</span>
            <kbd>⌘ K</kbd>
          </button>

          <Link href="/" className="brand-logo brand-logo--center" onClick={closeMenu}>
            <span className="brand-lockup">
              <span className="brand-word">NASEER</span>
              <span className="brand-mark" aria-hidden="true">❧</span>
            </span>
            <span className="brand-sub">PERFUMES</span>
          </Link>

          <div className="header-actions">
            <CartNavLink />
            <RegionSelector />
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
            <Link key={item.href} href={item.href}>{item.label}</Link>
          ))}
        </nav>

        <nav
          id="mobile-navigation"
          className={menuOpen ? "mobile-nav mobile-nav--open" : "mobile-nav"}
          aria-label="Mobile navigation"
          aria-hidden={!menuOpen}
        >
          {navigation.map((item) => (
            <Link key={item.href} href={item.href} onClick={closeMenu}>
              {item.label}
            </Link>
          ))}
          <CartNavLink onNavigate={closeMenu} />
          <button type="button" className="mobile-nav-search" onClick={() => { closeMenu(); setSearchOpen(true); }}>
            <Search size={16} /> SEARCH
          </button>
        </nav>
      </header>
      <SearchPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
