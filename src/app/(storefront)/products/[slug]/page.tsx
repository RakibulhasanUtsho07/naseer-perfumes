
import Link from "next/link";
import { notFound } from "next/navigation";

import {
  ArrowLeft,
  ArrowUpRight,
} from "lucide-react";

import {
  products,
  getProductBySlug,
} from "@/data/products";

import ProductGallery from "@/components/products/ProductGallery";

import AddToCartButton from "@/components/cart/AddToCartButton";

// Generate static product routes.
export function generateStaticParams() {
  return products.map((product) => ({
    slug: product.slug,
  }));
}

type ProductPageProps = {
  params: Promise<{
    slug: string;
  }>;
};

export default async function ProductDetailsPage({
  params,
}: ProductPageProps) {
  const { slug } = await params;

  const product = getProductBySlug(slug);

  // Show 404 for unknown products.
  if (!product) {
    notFound();
  }

  return (
    <main className="product-detail-page">
      <div className="container-shell">

        {/* =================================
            BREADCRUMB NAVIGATION
        ================================= */}

        <nav
          className="product-breadcrumb"
          aria-label="Breadcrumb"
        >
          <Link href="/">
            Home
          </Link>

          <span>/</span>

          <Link href="/#collection">
            Collection
          </Link>

          <span>/</span>

          <span aria-current="page">
            {product.name}
          </span>
        </nav>

        <div className="product-detail-grid">

          {/* =================================
              LEFT: PRODUCT IMAGE GALLERY
          ================================= */}

          <section
            className="product-viewer-section"
            aria-label="Product gallery"
          >
            <ProductGallery
              productSlug={product.slug}
              productName={product.name}
              productNumber={product.number}
            />
          </section>

          {/* =================================
              RIGHT: PRODUCT INFORMATION
          ================================= */}

          <section className="product-information">

            {/* Back Navigation */}
            <Link
              href="/#collection"
              className="product-back-link"
            >
              <ArrowLeft size={15} />

              <span>
                BACK TO COLLECTION
              </span>
            </Link>

            {/* Product Category */}
            <span className="section-kicker">
              NASEER PERFUMES · {product.category}
            </span>

            {/* Product Name */}
            <h1 className="product-detail-title">
              {product.name}
            </h1>

            {/* Product Price */}
            <div className="product-detail-price">
              {product.price}
            </div>

            <div className="product-divider" />

            {/* Product Description */}
            <p className="product-detail-description">
              {product.description}
            </p>

            {/* Product Specifications */}
            <div className="product-information-grid">

              <div>
                <span>COLLECTION</span>

                <strong>
                  {product.category}
                </strong>
              </div>

              <div>
                <span>SIZE</span>

                <strong>
                  {product.size}
                </strong>
              </div>

              <div>
                <span>AVAILABILITY</span>

                <strong>
                  Details to be confirmed
                </strong>
              </div>

              <div>
                <span>PRODUCT CODE</span>

                <strong>
                  NP-{product.number}
                </strong>
              </div>

            </div>

            {/* Fragrance Notes */}
            <div className="product-notes">

              <h2>
                Fragrance Notes
              </h2>

              <div className="product-note-row">
                <span>
                  01 — TOP NOTES
                </span>

                <strong>
                  {product.notes.top}
                </strong>
              </div>

              <div className="product-note-row">
                <span>
                  02 — HEART NOTES
                </span>

                <strong>
                  {product.notes.heart}
                </strong>
              </div>

              <div className="product-note-row">
                <span>
                  03 — BASE NOTES
                </span>

                <strong>
                  {product.notes.base}
                </strong>
              </div>

            </div>

            {/* Development Notice */}
            <div className="product-information-notice">
              This is a development concept. Official product
              specifications, fragrance notes, pricing and
              availability will be updated after the official
              product catalogue is finalized.
            </div>

            {/* Add To Cart */}
            <div className="product-cart-action">
              <AddToCartButton
                product={product}
              />
            </div>

            {/* Explore Other Products */}
            <Link
              href="/#collection"
              className="gold-button product-explore-button"
            >
              Explore Other Concepts

              <ArrowUpRight size={16} />
            </Link>

          </section>

        </div>

      </div>
    </main>
  );
}
