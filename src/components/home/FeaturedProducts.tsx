"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { products } from "@/data/products";

const categories = [
  { label: "All Fragrances", value: "ALL" },
  { label: "Warm & Amber", value: "WARM & AMBER" },
  { label: "Fresh & Aquatic", value: "FRESH & AQUATIC" },
  { label: "Floral & Woody", value: "FLORAL & WOODY" },
];

const collectionImages: Record<string, { folder: string; theme: string; title: string }> = {
  "fragrance-concept-01": { folder: "amber", theme: "amber", title: "Warm & Amber" },
  "fragrance-concept-02": { folder: "aquatic", theme: "aquatic", title: "Fresh & Aquatic" },
  "fragrance-concept-03": { folder: "floral-woody", theme: "floral", title: "Floral & Woody" },
};

export default function FeaturedProducts() {
  const [activeCategory, setActiveCategory] = useState("ALL");
  const [failedImages, setFailedImages] = useState<string[]>([]);

  const filteredProducts =
    activeCategory === "ALL"
      ? products
      : products.filter((product) => product.category === activeCategory);

  return (
    <section id="collection" className="featured-section naseer-collection-showcase" aria-labelledby="collection-heading">
      <div className="container-shell">
        <div className="naseer-collection-showcase__intro">
          <div>
            <span className="naseer-cinema-kicker"><span aria-hidden="true" />THE WORLD OF NASEER</span>
            <h2 id="collection-heading">Three moods.<br /><em>One signature.</em></h2>
          </div>
          <p className="naseer-collection-showcase__intro-copy">
            Discover the fragrance world that speaks your language. Each collection has its own atmosphere, character and point of view.
          </p>
        </div>

        <div className="naseer-collection-showcase__filter-bar">
          <div className="naseer-collection-showcase__filters" role="group" aria-label="Filter products by fragrance category">
            {categories.map((category) => {
              const active = activeCategory === category.value;
              return (
                <button
                  key={category.value}
                  type="button"
                  className={active ? "is-active" : ""}
                  onClick={() => setActiveCategory(category.value)}
                  aria-pressed={active}
                >
                  {category.label}
                </button>
              );
            })}
          </div>
          <span className="naseer-collection-showcase__count" aria-live="polite">
            {String(filteredProducts.length).padStart(2, "0")} / 03 WORLDS
          </span>
        </div>
      </div>

      <div className={"naseer-collection-showcase__worlds" + (filteredProducts.length === 1 ? " is-filtered" : "")}>
        {filteredProducts.map((product, index) => {
          const collection = collectionImages[product.slug] ?? { folder: "amber", theme: "amber", title: product.category };
          const failed = failedImages.includes(product.slug);

          return (
            <article className={"naseer-world-card naseer-world-card--" + collection.theme} key={product.slug}>
              <Link href={"/products/" + product.slug} className="naseer-world-card__link" aria-label={"Discover " + collection.title + " — " + product.name}>
                {!failed ? (
                  <Image
                    src={"/images/products/" + collection.folder + "/front.webp"}
                    alt={collection.title + " perfume bottle"}
                    fill
                    sizes="(max-width: 760px) 100vw, (max-width: 980px) 50vw, 33vw"
                    className="naseer-world-card__image"
                    onError={() => setFailedImages((current) => current.includes(product.slug) ? current : [...current, product.slug])}
                  />
                ) : (
                  <div className="naseer-world-card__image-fallback">NASEER<span>PERFUMES</span></div>
                )}
                <span className="naseer-world-card__veil" aria-hidden="true" />
                <span className="naseer-world-card__topline">
                  <span>COLLECTION {product.number}</span>
                  <span>0{index + 1} / 03</span>
                </span>
                <span className="naseer-world-card__content">
                  <span className="naseer-world-card__eyebrow">THE NASEER COLLECTION</span>
                  <span className="naseer-world-card__title">{collection.title}</span>
                  <span className="naseer-world-card__product">{product.name}</span>
                  <span className="naseer-world-card__action">
                    EXPLORE THE FRAGRANCE
                    <span><ArrowUpRight size={17} /></span>
                  </span>
                </span>
              </Link>
            </article>
          );
        })}
      </div>

      <div className="container-shell">
        <div className="naseer-collection-showcase__signature">
          <span>FIND THE SCENT THAT FEELS LIKE YOU</span>
          <span aria-hidden="true">N.</span>
          <span>NASEER PERFUMES · EST. 2026</span>
        </div>
      </div>
    </section>
  );
}
