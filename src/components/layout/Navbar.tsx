"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Menu, Search, X } from "lucide-react";

import CartNavLink from "@/components/cart/CartNavLink";
import CartTrigger from "@/components/cart/CartTrigger";
import RegionSelector from "@/components/layout/RegionSelector";
import SearchPalette from "@/components/layout/SearchPalette";

const navigation = [
  { label: "COLLECTION", href: "/collection" },
  { label: "OUR STORY", href: "/our-story" },
  { label: "JOURNAL", href: "/journal" },
  { label: "SOCIAL HUB", href: "/social" },
  { label: "STORES", href: "/stores" },
  { label: "CONTACT", href: "/contact" },
];

export default function Navbar() {
  const pathname = usePathname();
  const reduceMotion = Boolean(useReducedMotion());
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [hasScrolled, setHasScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const isHome = pathname === "/";

  const closeMenu = () => setMenuOpen(false);

  useEffect(() => {
    let previousY = window.scrollY;
    function handleScroll() {
      const currentY = window.scrollY;
      setHasScrolled(currentY > 36);
      if (menuOpen) {
        previousY = currentY;
        return;
      }
      if (currentY < 36) {
        setHidden(false);
      } else if (currentY - previousY > 7 && currentY > 160) {
        setHidden(true);
      } else if (previousY - currentY > 7) {
        setHidden(false);
      }
      previousY = currentY;
    }
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, [menuOpen]);

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
        setMenuOpen(false);
      }
      if (event.key === "Escape") {
        setSearchOpen(false);
        setMenuOpen(false);
      }
    }
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  const headerState = isHome
    ? (hasScrolled ? "site-header--home-fixed" : "site-header--home-top")
    : "site-header--solid";

  return (
    <>
      <header className={`site-header ${headerState} ${hidden ? "site-header--hidden" : ""} ${menuOpen ? "site-header--menu-open" : ""}`}>
        <div className="announcement-bar">
          <span>AN INDIVIDUAL EXPRESSION · A PERSONAL FRAGRANCE</span>
        </div>

        <div className="navbar-top container-shell">
          <Link href="/" className="brand-logo brand-logo--center" onClick={closeMenu} aria-label="Naseer Perfumes home">
            <span className="brand-lockup">
              <span className="brand-word">NASEER</span>
              <span className="brand-mark" aria-hidden="true">❧</span>
            </span>
            <span className="brand-sub">PERFUMES</span>
          </Link>

          <nav className="desktop-nav" aria-label="Main navigation">
            {navigation.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={pathname === item.href ? "page" : undefined}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="header-actions">
            <button
              type="button"
              className="header-search"
              onClick={() => setSearchOpen(true)}
              aria-label="Search fragrances"
              aria-haspopup="dialog"
            >
              <Search size={15} strokeWidth={1.7} />
              <span>SEARCH</span>
              <kbd>⌘ K</kbd>
            </button>
            <Link href="/find-your-scent" className="header-quiz-link">
              FIND YOUR SCENT <ArrowRight size={13} />
            </Link>
            <CartTrigger />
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

        <AnimatePresence initial={false}>
          {menuOpen && (
            <motion.nav
              id="mobile-navigation"
              className="mobile-nav mobile-nav--full"
              aria-label="Mobile navigation"
              initial={reduceMotion ? false : { opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -12 }}
              transition={{ duration: reduceMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="mobile-nav__inner">
                <span className="mobile-nav__eyebrow">THE WORLD OF NASEER</span>
                {navigation.map((item, index) => (
                  <motion.div
                    key={item.href}
                    initial={reduceMotion ? false : { opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: reduceMotion ? 0 : 0.32, delay: reduceMotion ? 0 : index * 0.055 }}
                  >
                    <Link href={item.href} onClick={closeMenu}>{item.label}</Link>
                  </motion.div>
                ))}
                <div className="mobile-nav__actions">
                  <Link href="/find-your-scent" className="mobile-quiz-link" onClick={closeMenu}>
                    FIND YOUR SCENT <ArrowRight size={14} />
                  </Link>
                  <CartNavLink onNavigate={closeMenu} />
                  <button
                    type="button"
                    className="mobile-nav-search"
                    onClick={() => { closeMenu(); setSearchOpen(true); }}
                  >
                    <Search size={16} /> SEARCH FRAGRANCES
                  </button>
                </div>
                <span className="mobile-nav__signature">A PERSONAL FRAGRANCE · EST. 2026</span>
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </header>

      <SearchPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
