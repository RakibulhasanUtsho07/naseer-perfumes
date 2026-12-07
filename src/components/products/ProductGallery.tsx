
"use client";

import Image from "next/image";
import { useState } from "react";
import {
  Rotate3D,
  ImageIcon,
} from "lucide-react";

import Product3DViewerLoader from "./Product3DViewerLoader";

type ProductGalleryProps = {
  productSlug: string;
  productName: string;
  productNumber: string;
};

type GalleryView = {
  id: string;
  label: string;
  src: string;
};

const productFolders: Record<string, string> = {
  "fragrance-concept-01": "amber",
  "fragrance-concept-02": "aquatic",
  "fragrance-concept-03": "floral-woody",
};

export default function ProductGallery({
  productSlug,
  productName,
  productNumber,
}: ProductGalleryProps) {
  const [activeView, setActiveView] = useState("front");
  const [failedImages, setFailedImages] = useState<string[]>([]);

  const folder =
    productFolders[productSlug] ?? productSlug;

  const views: GalleryView[] = [
    {
      id: "front",
      label: "Front",
      src: `/images/products/${folder}/front.webp`,
    },
    {
      id: "side",
      label: "Side",
      src: `/images/products/${folder}/side.webp`,
    },
    {
      id: "angle-45",
      label: "45° View",
      src: `/images/products/${folder}/angle-45.webp`,
    },
    {
      id: "back",
      label: "Back",
      src: `/images/products/${folder}/back.webp`,
    },
  ];

  const activeImage = views.find(
    (view) => view.id === activeView
  );

  const imageFailed =
    activeImage !== undefined &&
    failedImages.includes(activeImage.id);

  function handleImageError(viewId: string) {
    setFailedImages((current) =>
      current.includes(viewId)
        ? current
        : [...current, viewId]
    );
  }

  return (
    <div className="product-gallery">

      {/* Main Gallery Stage */}
      <div className="product-gallery-stage">

        <div className="product-viewer-glow" />

        {/* Product Number */}
        <span className="product-viewer-number">
          N° {productNumber}
        </span>

        {/* Image View */}
        {activeView !== "3d" && activeImage && (
          imageFailed ? (
            <div className="product-gallery-placeholder">
              <ImageIcon size={38} />

              <h3>Product Image Not Available</h3>

              <p>
                Add the generated image to:
              </p>

              <code>{activeImage.src}</code>

              <span>
                {productName}
              </span>
            </div>
          ) : (
            <div className="product-gallery-main-image">
              <Image
                src={activeImage.src}
                alt={`${productName} - ${activeImage.label} view`}
                fill
                priority={activeView === "front"}
                sizes="(max-width: 680px) 100vw, 50vw"
                style={{
                  objectFit: "contain",
                  padding: "45px",
                }}
                onError={() =>
                  handleImageError(activeImage.id)
                }
              />
            </div>
          )
        )}

        {/* Three.js Viewer */}
        {activeView === "3d" && (
          <div className="product-gallery-3d">
            <Product3DViewerLoader />
          </div>
        )}

        {/* Bottom Hint */}
        <div className="product-gallery-hint">
          {activeView === "3d" ? (
            <>
              <Rotate3D size={15} />
              DRAG TO ROTATE · SCROLL TO ZOOM
            </>
          ) : (
            <>
              <ImageIcon size={14} />
              PREMIUM PRODUCT PHOTOGRAPHY
            </>
          )}
        </div>

      </div>

      {/* Image Thumbnails */}
      <div
        className="product-gallery-thumbnails"
        role="group"
        aria-label="Product image views"
      >
        {views.map((view) => {
          const failed = failedImages.includes(view.id);

          return (
            <button
              key={view.id}
              type="button"
              className={`product-gallery-thumbnail ${
                activeView === view.id
                  ? "product-gallery-thumbnail--active"
                  : ""
              }`}
              onClick={() => setActiveView(view.id)}
              aria-pressed={activeView === view.id}
            >
              <span className="product-thumbnail-image">
                {!failed ? (
                  <Image
                    src={view.src}
                    alt=""
                    fill
                    sizes="100px"
                    style={{ objectFit: "contain" }}
                    onError={() =>
                      handleImageError(view.id)
                    }
                  />
                ) : (
                  <ImageIcon size={18} />
                )}
              </span>

              <span className="product-thumbnail-label">
                {view.label}
              </span>
            </button>
          );
        })}

        {/* 3D View Button */}
        <button
          type="button"
          className={`product-gallery-thumbnail ${
            activeView === "3d"
              ? "product-gallery-thumbnail--active"
              : ""
          }`}
          onClick={() => setActiveView("3d")}
          aria-pressed={activeView === "3d"}
        >
          <span className="product-thumbnail-3d">
            <Rotate3D size={23} />
          </span>

          <span className="product-thumbnail-label">
            3D View
          </span>
        </button>
      </div>

      <p className="product-gallery-caption">
        Explore the fragrance from every angle.
      </p>

    </div>
  );
}
