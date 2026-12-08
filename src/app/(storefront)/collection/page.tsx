import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import EditorialPage from "@/components/ui/EditorialPage";
import { products } from "@/data/products";

export const metadata: Metadata = {
  title: "The Collections",
  description: "Explore the three fragrance worlds of Naseer Perfumes.",
  alternates: { canonical: "/collection" },
};

export default function CollectionPage() {
  return (
    <EditorialPage
      eyebrow="THE WORLD OF NASEER"
      title={<>Three moods.<br /><em>One signature.</em></>}
      description="Explore three fragrance directions, each with its own mood and point of view."
    >
      <div className="collection-index">
        {products.map((product) => (
          <article className="collection-index__card" key={product.slug}>
            <Link className="collection-index__image" href={`/products/${product.slug}`} aria-label={`Explore ${product.collection}`}>
              <Image src={product.images[0].src} alt={product.images[0].alt} fill sizes="(max-width: 760px) 90vw, 30vw" />
            </Link>
            <div className="collection-index__meta">
              <span>COLLECTION {product.number}</span>
              <span>{product.mood.toUpperCase()}</span>
            </div>
            <h2 className="collection-index__name">{product.collection}</h2>
            <p className="collection-index__tagline">{product.tagline === "[FILL]" ? "Fragrance details to be confirmed." : product.tagline}</p>
            <Link className="text-link" href={`/products/${product.slug}`}>DISCOVER THE FRAGRANCE <ArrowUpRight size={14} /></Link>
          </article>
        ))}
      </div>
    </EditorialPage>
  );
}
