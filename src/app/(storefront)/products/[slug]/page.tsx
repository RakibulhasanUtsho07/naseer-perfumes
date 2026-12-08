import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight } from "lucide-react";

import { products, getProductBySlug, isProductPublishable } from "@/data/products";
import ProductGallery from "@/components/products/ProductGallery";
import ProductPurchasePanel from "@/components/products/ProductPurchasePanel";

const siteUrl = "https://naseer-perfumes.vercel.app";

export function generateStaticParams() {
  return products.map((product) => ({ slug: product.slug }));
}

type ProductPageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = getProductBySlug(slug);
  if (!product) return { title: "Fragrance not found", robots: { index: false, follow: false } };

  const publishable = isProductPublishable(product);
  const image = product.images[0]?.src ?? "/images/products/amber/front.webp";

  return {
    title: product.name,
    description: product.description,
    alternates: { canonical: `/products/${product.slug}` },
    robots: { index: publishable, follow: true },
    openGraph: {
      type: "website",
      title: `${product.name} | Naseer Perfumes`,
      description: product.description,
      url: `${siteUrl}/products/${product.slug}`,
      images: [{ url: image, alt: product.images[0]?.alt ?? product.name }],
    },
    twitter: {
      card: "summary_large_image",
      title: product.name,
      description: product.description,
      images: [image],
    },
  };
}

function displayValues(values: string[]) {
  const confirmed = values.filter((value) => value !== "[FILL]");
  return confirmed.length ? confirmed.join(" · ") : "To be confirmed";
}

function PerformanceMeter({ label, value, note }: { label: string; value: number | null; note: string }) {
  const clamped = value === null ? 0 : Math.max(0, Math.min(5, value));
  return (
    <div className="scent-performance__item">
      <div className="scent-performance__label">
        <span>{label}</span>
        <strong>{note === "[FILL]" ? "To be confirmed" : note}</strong>
      </div>
      <div className="scent-performance__dots" role="img" aria-label={`${label}: ${value === null ? "to be confirmed" : `${clamped} out of 5`}`}>
        {Array.from({ length: 5 }, (_, index) => (
          <span key={index} className={index < clamped ? "is-filled" : ""} />
        ))}
      </div>
    </div>
  );
}

export default async function ProductDetailsPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const product = getProductBySlug(slug);
  if (!product) notFound();

  const relatedProducts = products.filter((item) => item.slug !== product.slug);
  const topNotes = displayValues(product.notes.top);
  const heartNotes = displayValues(product.notes.heart);
  const baseNotes = displayValues(product.notes.base);
  const publishable = isProductPublishable(product);

  const productJsonLd = publishable
    ? {
        "@context": "https://schema.org",
        "@type": "Product",
        name: product.name,
        description: product.description,
        image: product.images.map((image) => new URL(image.src, siteUrl).toString()),
        sku: `NP-${product.number}`,
        category: product.collection,
        brand: { "@type": "Brand", name: "Naseer Perfumes" },
        offers: product.sizes
          .filter((size) => size.ml !== null && size.price !== null)
          .map((size) => ({
            "@type": "Offer",
            url: `${siteUrl}/products/${product.slug}`,
            priceCurrency: "BDT",
            price: size.price,
            availability: product.inStock
              ? "https://schema.org/InStock"
              : "https://schema.org/OutOfStock",
            itemOffered: { "@type": "Product", name: product.name, size: `${size.ml} ml` },
          })),
      }
    : null;

  return (
    <main className="product-detail-page product-detail-page--editorial">
      {productJsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(productJsonLd).replace(/</g, "\\u003c"),
          }}
        />
      ) : null}
      <div className="container-shell">
        <nav className="product-breadcrumb" aria-label="Breadcrumb">
          <Link href="/">Home</Link><span>/</span><Link href="/collection">Collection</Link><span>/</span>
          <span aria-current="page">{product.name}</span>
        </nav>

        <div className="product-detail-grid">
          <section className="product-viewer-section" aria-label="Product gallery">
            <ProductGallery product={product} />
          </section>

          <section className="product-information">
            <Link href="/collection" className="product-back-link">
              <ArrowLeft size={15} /><span>BACK TO COLLECTION</span>
            </Link>
            <span className="section-kicker">NASEER PERFUMES · {product.collection.toUpperCase()}</span>
            <h1 className="product-detail-title">{product.name}</h1>
            <p className="product-detail-tagline">{product.tagline === "[FILL]" ? "A personal fragrance." : product.tagline}</p>
            <div className="product-detail-price">{product.price}</div>
            <div className="product-divider" />
            <p className="product-detail-description">{product.description}</p>

            <div className="product-information-grid">
              <div><span>COLLECTION</span><strong>{product.collection}</strong></div>
              <div><span>SIZE</span><strong>{product.size}</strong></div>
              <div><span>AVAILABILITY</span><strong>{product.inStock === null ? "To be confirmed" : product.inStock ? "In stock" : "Out of stock"}</strong></div>
              <div><span>PRODUCT CODE</span><strong>NP-{product.number}</strong></div>
            </div>

            <ProductPurchasePanel product={product} />

            <div className="scent-pyramid">
              <div className="scent-pyramid__heading">
                <span>THE FRAGRANCE</span>
                <h2>A scent in <em>three layers.</em></h2>
              </div>
              <div className="scent-pyramid__layer scent-pyramid__layer--top">
                <span>01</span><div><small>TOP NOTES</small><strong>{topNotes}</strong></div>
              </div>
              <div className="scent-pyramid__layer scent-pyramid__layer--heart">
                <span>02</span><div><small>HEART NOTES</small><strong>{heartNotes}</strong></div>
              </div>
              <div className="scent-pyramid__layer scent-pyramid__layer--base">
                <span>03</span><div><small>BASE NOTES</small><strong>{baseNotes}</strong></div>
              </div>
            </div>

            <div className="scent-performance">
              <div className="scent-performance__heading">
                <span>FRAGRANCE PROFILE</span>
                <h2>Character & <em>wear.</em></h2>
              </div>
              <PerformanceMeter label="LONGEVITY" value={product.longevity.value} note={product.longevity.label} />
              <PerformanceMeter label="PROJECTION" value={product.projection.value} note={product.projection.label} />
              <div className="scent-performance__metadata">
                <div><span>SEASON</span><strong>{displayValues(product.season)}</strong></div>
                <div><span>OCCASION</span><strong>{displayValues(product.occasion)}</strong></div>
              </div>
            </div>

            <div className="product-accordions">
              <details>
                <summary>DESCRIPTION</summary>
                <p>{product.description}</p>
              </details>
              <details>
                <summary>HOW TO WEAR</summary>
                <p>[FILL: Add the brand-approved application and wear guidance.]</p>
              </details>
              <details>
                <summary>SHIPPING & RETURNS</summary>
                <p>Delivery timelines and return eligibility are pending confirmation.</p>
                <Link href="/policies/shipping">SHIPPING INFORMATION <ArrowUpRight size={13} /></Link>
                <Link href="/policies/returns">RETURNS INFORMATION <ArrowUpRight size={13} /></Link>
              </details>
            </div>
          </section>
        </div>

        <section className="you-may-like" aria-labelledby="you-may-like-heading">
          <div className="you-may-like__heading">
            <span>CONTINUE DISCOVERING</span>
            <h2 id="you-may-like-heading">You may also <em>like.</em></h2>
          </div>
          <div className="you-may-like__grid">
            {relatedProducts.map((related) => (
              <Link href={`/products/${related.slug}`} className="you-may-like__card" key={related.slug}>
                <span className="you-may-like__image">
                  <Image src={related.images[0].src} alt={related.images[0].alt} fill sizes="(max-width: 760px) 88vw, 32vw" />
                </span>
                <span className="you-may-like__meta">{related.collection.toUpperCase()} · {related.number}</span>
                <strong>{related.name}</strong>
                <span className="you-may-like__action">DISCOVER <ArrowUpRight size={14} /></span>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
