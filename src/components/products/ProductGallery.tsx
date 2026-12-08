"use client";

import Image from "next/image";
import { useState } from "react";
import { Rotate3D, ImageIcon } from "lucide-react";

import type { ProductConcept } from "@/data/products";
import Product3DViewerLoader from "./Product3DViewerLoader";

type ProductGalleryProps = {
  product: ProductConcept;
};

export default function ProductGallery({ product }: ProductGalleryProps) {
  const [activeView, setActiveView] = useState("front");
  const [failedImages, setFailedImages] = useState<string[]>([]);

  const activeImage = product.images.find((image) => image.view === activeView);
  const imageFailed = activeImage !== undefined && failedImages.includes(activeImage.view);

  function handleImageError(viewId: string) {
    setFailedImages((current) => current.includes(viewId) ? current : [...current, viewId]);
  }

  return (
    <div className="product-gallery">
      <div className="product-gallery-stage">
        <div className="product-viewer-glow" />
        <span className="product-viewer-number">N° {product.number}</span>

        {activeView !== "3d" && activeImage && (
          imageFailed ? (
            <div className="product-gallery-placeholder">
              <ImageIcon size={38} />
              <h3>Product Image Not Available</h3>
              <p>Add the generated image to:</p>
              <code>{activeImage.src}</code>
              <span>{product.name}</span>
            </div>
          ) : (
            <div className="product-gallery-main-image">
              <Image
                src={activeImage.src}
                alt={activeImage.alt}
                fill
                preload={activeView === "front"}
                sizes="(max-width: 680px) 100vw, 50vw"
                style={{ objectFit: "contain", padding: "45px" }}
                onError={() => handleImageError(activeImage.view)}
              />
            </div>
          )
        )}

        {activeView === "3d" && (
          <div className="product-gallery-3d"><Product3DViewerLoader /></div>
        )}

        <div className="product-gallery-hint">
          {activeView === "3d" ? (
            <><Rotate3D size={15} />DRAG TO ROTATE · SCROLL TO ZOOM</>
          ) : (
            <><ImageIcon size={14} />PREMIUM PRODUCT PHOTOGRAPHY</>
          )}
        </div>
      </div>

      <div className="product-gallery-thumbnails" role="group" aria-label="Product image views">
        {product.images.map((view) => {
          const failed = failedImages.includes(view.view);
          return (
            <button
              key={view.view}
              type="button"
              className={`product-gallery-thumbnail ${activeView === view.view ? "product-gallery-thumbnail--active" : ""}`}
              onClick={() => setActiveView(view.view)}
              aria-pressed={activeView === view.view}
              aria-label={`Show ${view.view} product image`}
            >
              <span className="product-thumbnail-image">
                {!failed ? (
                  <Image
                    src={view.src}
                    alt=""
                    fill
                    sizes="100px"
                    style={{ objectFit: "contain" }}
                    onError={() => handleImageError(view.view)}
                  />
                ) : <ImageIcon size={18} />}
              </span>
              <span className="product-thumbnail-label">{view.view.replace("-", " ")}</span>
            </button>
          );
        })}

        <button
          type="button"
          className={`product-gallery-thumbnail ${activeView === "3d" ? "product-gallery-thumbnail--active" : ""}`}
          onClick={() => setActiveView("3d")}
          aria-pressed={activeView === "3d"}
          aria-label="Show interactive 3D product viewer"
        >
          <span className="product-thumbnail-3d"><Rotate3D size={23} /></span>
          <span className="product-thumbnail-label">3D View</span>
        </button>
      </div>

      <p className="product-gallery-caption">Explore the fragrance from every angle.</p>
    </div>
  );
}
