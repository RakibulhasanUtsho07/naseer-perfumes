"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Search, X } from "lucide-react";

import { getProductNotes, products } from "@/data/products";

type SearchPaletteProps = {
  open: boolean;
  onClose: () => void;
};

export default function SearchPalette({ open, onClose }: SearchPaletteProps) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus());

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = panelRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("keydown", handleKeyDown);
      previouslyFocused?.focus();
    };
  }, [open, onClose]);

  const results = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    if (!normalized) return products;
    return products.filter((product) => {
      const searchable = [
        product.name,
        product.tagline,
        product.collection,
        product.mood,
        product.category,
        product.description,
        ...getProductNotes(product),
      ].join(" ").toLocaleLowerCase();
      return searchable.includes(normalized);
    });
  }, [query]);

  if (!open) return null;

  return (
    <div
      className="search-palette-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section ref={panelRef} className="search-palette" role="dialog" aria-modal="true" aria-labelledby="search-palette-title">
        <div className="search-palette__topline">
          <span id="search-palette-title">FIND YOUR FRAGRANCE</span>
          <button type="button" onClick={onClose} aria-label="Close search"><X size={19} /></button>
        </div>
        <label className="search-palette__field">
          <Search size={20} aria-hidden="true" />
          <span className="sr-only">Search by fragrance, note or mood</span>
          <input ref={inputRef} type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search a scent, note or mood..." autoComplete="off" />
          <kbd>ESC</kbd>
        </label>
        <div className="search-palette__meta">
          <span>{query ? "SEARCH RESULTS" : "EXPLORE THE COLLECTION"}</span>
          <span>{results.length.toString().padStart(2, "0")} FRAGRANCES</span>
        </div>
        <div className="search-palette__results" role="listbox" aria-label="Fragrance search results">
          {results.length ? results.map((product) => (
            <Link key={product.slug} href={`/products/${product.slug}`} className="search-palette__result" role="option" aria-selected="false" onClick={onClose}>
              <span className="search-palette__thumb"><Image src={product.images[0].src} alt="" fill sizes="64px" /></span>
              <span className="search-palette__result-copy">
                <small>{product.collection}</small>
                <strong>{product.name}</strong>
                <span>{getProductNotes(product).join(" · ") || "Fragrance notes to be confirmed"}</span>
              </span>
              <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
          )) : (
            <p className="search-palette__empty">No fragrance found. Try a collection name or a different note.</p>
          )}
        </div>
        <p className="search-palette__hint">SEARCH BY NAME · NOTE · MOOD</p>
      </section>
    </div>
  );
}
