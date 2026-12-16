"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Heart, Menu, Search, X } from "lucide-react";

import CartTrigger from "@/components/cart/CartTrigger";
import RegionSelector from "@/components/layout/RegionSelector";
import SearchPalette from "@/components/layout/SearchPalette";

const navigation = [
  { label: "HOME", href: "/" },
  { label: "ABOUT", href: "/our-story" },
  { label: "COLLECTIONS", href: "/collection" },
  { label: "SHOP", href: "/collection" },
];

function isNavigationActive(label: string, href: string, pathname: string) {
  if (label === "HOME") return pathname === "/";
  if (label === "SHOP") {
    return pathname.startsWith("/products") || pathname === "/cart" || pathname === "/checkout";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function Navbar() {
  const pathname = usePathname();
  const headerRef = useRef<HTMLElement | null>(null);
  const [menuPath, setMenuPath] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [wishlistOpen, setWishlistOpen] = useState(false);
  const [hasScrolled, setHasScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const isHome = pathname === "/";
  const menuOpen = menuPath === pathname;

  const closeMenu = useCallback(() => setMenuPath(null), []);
  const closeSearch = useCallback(() => setSearchOpen(false), []);

  useEffect(() => {
    let previousY = window.scrollY;

    function handleScroll() {
      const currentY = window.scrollY;
      setHasScrolled(currentY > 36);
      if (menuPath === pathname) {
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
  }, [menuPath, pathname]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
        setMenuPath(null);
        setWishlistOpen(false);
      }
      if (event.key === "Escape") {
        setSearchOpen(false);
        setMenuPath(null);
        setWishlistOpen(false);
      }
    }

    function handleHistoryNavigation() {
      setMenuPath(null);
      setWishlistOpen(false);
    }

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("popstate", handleHistoryNavigation);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("popstate", handleHistoryNavigation);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen && !wishlistOpen) return;

    function handleOutsidePointer(event: PointerEvent) {
      if (!(event.target instanceof Node) || headerRef.current?.contains(event.target)) return;
      setMenuPath(null);
      setWishlistOpen(false);
    }

    document.addEventListener("pointerdown", handleOutsidePointer);
    return () => document.removeEventListener("pointerdown", handleOutsidePointer);
  }, [menuOpen, wishlistOpen]);

  const headerState = isHome
    ? (hasScrolled ? "site-header--home-fixed" : "site-header--home-top")
    : "site-header--solid";

  return (
    <>
      <header
        ref={headerRef}
        className={`site-header aura-navbar ${headerState} ${hasScrolled ? "aura-navbar--scrolled" : ""} ${hidden ? "site-header--hidden" : ""} ${menuOpen ? "aura-navbar--menu-open" : ""}`}
      >
        <div className="navbar-top container-shell aura-navbar__inner">
          <Link href="/" className="brand-logo aura-navbar__brand" onClick={closeMenu} aria-label="Naseer Perfumes home">
            <span className="brand-word">NASEER</span>
            <span className="brand-sub">PERFUMES</span>
          </Link>

          <nav className="desktop-nav aura-navbar__links" aria-label="Primary">
            {navigation.map((item) => {
              const active = isNavigationActive(item.label, item.href, pathname);
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  className={active ? "is-active" : ""}
                  aria-current={active ? "page" : undefined}
                >
                  <span className="aura-navbar__link-index" aria-hidden="true">0{navigation.indexOf(item) + 1}</span>
                  <span className="aura-navbar__link-label">{item.label}</span>
                  <span className="aura-navbar__link-underline" aria-hidden="true" />
                </Link>
              );
            })}
          </nav>

          <div className="header-actions aura-navbar__actions">
            <button
              type="button"
              className="aura-navbar__icon aura-navbar__search"
              onClick={() => {
                setSearchOpen(true);
                setMenuPath(null);
                setWishlistOpen(false);
              }}
              aria-label="Search fragrances"
              aria-haspopup="dialog"
            >
              <Search size={20} strokeWidth={1.55} />
            </button>

            <span className="aura-navbar__divider" aria-hidden="true" />

            <div className="aura-navbar__wishlist-wrap">
              <button
                type="button"
                className="aura-navbar__icon"
                onClick={() => setWishlistOpen((open) => !open)}
                aria-label="Wishlist"
                aria-expanded={wishlistOpen}
                aria-controls="wishlist-notice"
              >
                <Heart size={20} strokeWidth={1.55} />
              </button>
              {wishlistOpen && (
                <div className="aura-navbar__wishlist-note" id="wishlist-notice" role="status">
                  <strong>Wishlist coming soon</strong>
                  <span>Saved fragrance lists are not available yet.</span>
                  <Link href="/collection" onClick={() => setWishlistOpen(false)}>Explore collection</Link>
                </div>
              )}
            </div>

            <CartTrigger />

            <div className="aura-navbar__region">
              <RegionSelector />
            </div>
          </div>

          <button
            type="button"
            className="mobile-menu-button aura-navbar__menu-toggle"
            aria-label={menuOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={menuOpen}
            aria-controls="mobile-navigation"
            onClick={() => {
              setWishlistOpen(false);
              setMenuPath(menuOpen ? null : pathname);
            }}
          >
            <span className="aura-navbar__menu-icon" aria-hidden="true">
              {menuOpen ? <X size={21} strokeWidth={1.5} /> : <Menu size={21} strokeWidth={1.5} />}
            </span>
            <span className="aura-navbar__menu-word" aria-hidden="true">{menuOpen ? "CLOSE" : "MENU"}</span>
          </button>
        </div>

        {menuOpen && (
          <nav id="mobile-navigation" className="aura-navbar__mobile-menu" aria-label="Mobile primary">
            <div className="aura-navbar__mobile-inner">
              <div className="aura-navbar__mobile-heading">
                <span className="aura-navbar__mobile-kicker">THE WORLD OF NASEER</span>
                <span className="aura-navbar__mobile-caption">Navigate the collection <i aria-hidden="true" /></span>
              </div>
              {navigation.map((item) => {
                const active = isNavigationActive(item.label, item.href, pathname);
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    className={active ? "is-active" : ""}
                    aria-current={active ? "page" : undefined}
                    onClick={closeMenu}
                  >
                    <span className="aura-navbar__mobile-index" aria-hidden="true">0{navigation.indexOf(item) + 1}</span>
                    <span className="aura-navbar__mobile-label">{item.label}</span>
                    <ArrowUpRight className="aura-navbar__mobile-arrow" size={17} strokeWidth={1.4} aria-hidden="true" />
                  </Link>
                );
              })}
              <div className="aura-navbar__mobile-tools">
                <Link href="/find-your-scent" onClick={closeMenu}>FIND YOUR SCENT ↗</Link>
                <RegionSelector id="store-region-mobile" />
              </div>
            </div>
          </nav>
        )}
      </header>

      <SearchPalette open={searchOpen} onClose={closeSearch} />
    </>
  );
}
