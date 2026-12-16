"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Heart, Menu, Search, X } from "lucide-react";

import CartTrigger from "@/components/cart/CartTrigger";
import RegionSelector from "@/components/layout/RegionSelector";
import SearchPalette from "@/components/layout/SearchPalette";

type NavigationItem = {
  label: string;
  href: string;
  preview: {
    eyebrow: string;
    title: string;
    description: string;
    action: string;
    actionHref: string;
    items: { number: string; title: string; detail: string; href: string }[];
  };
};

const navigation: NavigationItem[] = [
  {
    label: "HOME",
    href: "/",
    preview: {
      eyebrow: "WELCOME TO NASEER",
      title: "A fragrance. A feeling. A signature.",
      description: "Discover three expressive fragrance directions and find the character that feels like your own.",
      action: "Explore the world of Naseer",
      actionHref: "/collection",
      items: [
        { number: "01", title: "Warm & Amber", detail: "Warmth with a rich character", href: "/collection" },
        { number: "02", title: "Fresh & Aquatic", detail: "A fresh, open expression", href: "/collection" },
        { number: "03", title: "Floral & Woody", detail: "Floral character with woody depth", href: "/collection" },
      ],
    },
  },
  {
    label: "ABOUT",
    href: "/our-story",
    preview: {
      eyebrow: "THE NASEER STORY",
      title: "The art of being remembered.",
      description: "A closer look at the ideas, creative perspective and fragrance character behind Naseer Perfumes.",
      action: "Discover our story",
      actionHref: "/our-story",
      items: [
        { number: "01", title: "Our story", detail: "Get to know Naseer", href: "/our-story" },
        { number: "02", title: "Our perspective", detail: "Fragrance as self-expression", href: "/our-story" },
        { number: "03", title: "Our world", detail: "Explore the Naseer experience", href: "/our-story" },
      ],
    },
  },
  {
    label: "COLLECTIONS",
    href: "/collection",
    preview: {
      eyebrow: "THREE FRAGRANCE DIRECTIONS",
      title: "Find your fragrance mood.",
      description: "Explore the three directions behind the Naseer fragrance concepts. Each one brings a different character to discover.",
      action: "View all collections",
      actionHref: "/collection",
      items: [
        { number: "01", title: "Warm & Amber", detail: "Warmth · Character · Depth", href: "/collection" },
        { number: "02", title: "Fresh & Aquatic", detail: "Freshness · Clarity · Ease", href: "/collection" },
        { number: "03", title: "Floral & Woody", detail: "Floral · Woods · Contrast", href: "/collection" },
      ],
    },
  },
  {
    label: "SHOP",
    href: "/collection",
    preview: {
      eyebrow: "EXPLORE THE COLLECTION",
      title: "Your next signature starts here.",
      description: "Browse the fragrance concepts, compare the different directions and discover the one you want to explore.",
      action: "Browse the collection",
      actionHref: "/collection",
      items: [
        { number: "01", title: "Discover", detail: "Start with a fragrance direction", href: "/collection" },
        { number: "02", title: "Compare", detail: "Explore the concept gallery", href: "/collection" },
        { number: "03", title: "Find your scent", detail: "Take the guided scent finder", href: "/find-your-scent" },
      ],
    },
  },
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
  const [hoveredNav, setHoveredNav] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [wishlistOpen, setWishlistOpen] = useState(false);
  const [hasScrolled, setHasScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);

  const isHome = pathname === "/";
  const menuOpen = menuPath === pathname;
  const activePreview = navigation.find((item) => item.label === hoveredNav)?.preview ?? null;

  const closeMenu = useCallback(() => setMenuPath(null), []);
  const closeSearch = useCallback(() => setSearchOpen(false), []);

  function handlePreviewBlur(event: React.FocusEvent<HTMLDivElement>) {
    const nextTarget = event.relatedTarget;
    if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) {
      setHoveredNav(null);
    }
  }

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
        setHoveredNav(null);
      }
      if (event.key === "Escape") {
        setSearchOpen(false);
        setMenuPath(null);
        setWishlistOpen(false);
        setHoveredNav(null);
      }
    }

    function handleHistoryNavigation() {
      setMenuPath(null);
      setWishlistOpen(false);
      setHoveredNav(null);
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
          <Link
            href="/"
            className="brand-logo aura-navbar__brand"
            onClick={() => { closeMenu(); setHoveredNav(null); }}
            aria-label="Naseer Perfumes home"
          >
            <span className="brand-word">NASEER</span>
            <span className="brand-sub">PERFUMES</span>
          </Link>

          <div
            className="aura-navbar__nav-wrap"
            onMouseLeave={() => setHoveredNav(null)}
            onBlurCapture={handlePreviewBlur}
          >
            <nav className="desktop-nav aura-navbar__links" aria-label="Primary">
              {navigation.map((item) => {
                const active = isNavigationActive(item.label, item.href, pathname);
                const previewOpen = hoveredNav === item.label;
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    className={active ? "is-active" : ""}
                    aria-current={active ? "page" : undefined}
                    aria-expanded={previewOpen}
                    aria-controls="desktop-navigation-preview"
                    onMouseEnter={() => setHoveredNav(item.label)}
                    onFocus={() => setHoveredNav(item.label)}
                    onClick={() => setHoveredNav(null)}
                    aria-haspopup="true"
                  >
                    <span className="aura-navbar__link-label">{item.label}</span>
                    <span className="aura-navbar__link-underline" aria-hidden="true" />
                  </Link>
                );
              })}
            </nav>

            {activePreview && (
              <div
                id="desktop-navigation-preview"
                className="aura-navbar__preview"
                data-preview-section={hoveredNav?.toLowerCase() ?? "home"}
                role="region"
                aria-label={activePreview.eyebrow}
                onMouseEnter={() => setHoveredNav(hoveredNav)}
              >
                <div className="aura-navbar__preview-intro">
                  <div className="aura-navbar__preview-topline">
                    <span className="aura-navbar__preview-eyebrow">{activePreview.eyebrow}</span>
                    <span className="aura-navbar__preview-counter">
                      0{navigation.findIndex((item) => item.label === hoveredNav) + 1} <i /> 04
                    </span>
                  </div>
                  <h2>{activePreview.title}</h2>
                  <p>{activePreview.description}</p>
                  <Link
                    href={activePreview.actionHref}
                    className="aura-navbar__preview-action"
                    onClick={() => setHoveredNav(null)}
                  >
                    {activePreview.action}
                    <ArrowUpRight size={15} strokeWidth={1.5} />
                  </Link>
                </div>
                <div className="aura-navbar__preview-items">
                  {activePreview.items.map((item, index) => (
                    <Link
                      key={item.number}
                      href={item.href}
                      className="aura-navbar__preview-item"
                      style={{ "--preview-index": index } as React.CSSProperties}
                      onClick={() => setHoveredNav(null)}
                    >
                      <span className="aura-navbar__preview-number">{item.number}</span>
                      <span className="aura-navbar__preview-item-copy">
                        <strong>{item.title}</strong>
                        <small>{item.detail}</small>
                      </span>
                      <ArrowUpRight className="aura-navbar__preview-arrow" size={17} strokeWidth={1.4} />
                    </Link>
                  ))}
                  <div className="aura-navbar__preview-footer">
                    <span>THE NASEER EDIT</span>
                    <span>DISCOVER <i /> EXPERIENCE <i /> REMEMBER</span>
                  </div>
                </div>
                <span className="aura-navbar__preview-watermark" aria-hidden="true">N</span>
              </div>
            )}
          </div>

          <div className="header-actions aura-navbar__actions">
            <button
              type="button"
              className="aura-navbar__icon aura-navbar__search"
              onClick={() => {
                setSearchOpen(true);
                setMenuPath(null);
                setWishlistOpen(false);
                setHoveredNav(null);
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
                onClick={() => {
                  setWishlistOpen((open) => !open);
                  setHoveredNav(null);
                }}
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
              setHoveredNav(null);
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
