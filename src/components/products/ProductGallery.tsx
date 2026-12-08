"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type TouchEvent } from "react";
import { Rotate3D, ImageIcon, Maximize2, X } from "lucide-react";

import type { ProductConcept } from "@/data/products";
import Product3DViewerLoader from "./Product3DViewerLoader";

type ProductGalleryProps = {
  product: ProductConcept;
};

export default function ProductGallery({ product }: ProductGalleryProps) {
  const [activeView, setActiveView] = useState("front");
  const [failedImages, setFailedImages] = useState<string[]>([]);
  const [zoomOpen, setZoomOpen] = useState(false);
  const touchStartX = useRef(0);
  const zoomCloseButtonRef = useRef<HTMLButtonElement>(null);

  const activeImage = product.images.find((image) => image.view === activeView);
  const imageFailed = activeImage !== undefined && failedImages.includes(activeImage.view);

  useEffect(() => {
    if (!zoomOpen) return;

    const previouslyFocused = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const frame = window.requestAnimationFrame(() => zoomCloseButtonRef.current?.focus());

    function handleLightboxKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setZoomOpen(false);
        return;
      }
      if (event.key !== "Tab") return;

      const closeButton = zoomCloseButtonRef.current;
      const lightbox = closeButton?.closest<HTMLElement>('[role="dialog"]');
      const focusable = lightbox?.querySelectorAll<HTMLElement>(
        'button:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])',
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

    window.addEventListener("keydown", handleLightboxKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("keydown", handleLightboxKeyDown);
      previouslyFocused?.focus();
    };
  }, [zoomOpen]);

  function handleImageError(viewId: string) {
    setFailedImages((current) => current.includes(viewId) ? current : [...current, viewId]);
  }

  function handleTouchStart(event: TouchEvent<HTMLDivElement>) {
    touchStartX.current = event.changedTouches[0]?.clientX ?? 0;
  }

  function handleTouchEnd(event: TouchEvent<HTMLDivElement>) {
    if (activeView === "3d" || zoomOpen) return;
    const endX = event.changedTouches[0]?.clientX ?? 0;
    const difference = endX - touchStartX.current;
    if (Math.abs(difference) < 48) return;
    const currentIndex = product.images.findIndex((image) => image.view === activeView);
    const nextIndex = difference < 0
      ? (currentIndex + 1) % product.images.length
      : (currentIndex - 1 + product.images.length) % product.images.length;
    const nextImage = product.images[nextIndex];
    if (nextImage) setActiveView(nextImage.view);
  }

  return (
    <div className="product-gallery">
      <div className="product-gallery-stage" onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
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
                className="product-gallery-main-image__asset"
                onError={() => handleImageError(activeImage.view)}
              />
              <button
                type="button"
                className="product-gallery-zoom"
                onClick={() => setZoomOpen(true)}
                aria-label="Open larger product image"
              >
                <Maximize2 size={16} />
              </button>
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
            <><ImageIcon size={14} />SWIPE TO EXPLORE · TAP TO ENLARGE</>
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

      {zoomOpen && activeImage && (
        <div
          className="product-image-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`Enlarged image of ${product.name}`}
        >
          <button ref={zoomCloseButtonRef} type="button" className="product-image-lightbox__close" onClick={() => setZoomOpen(false)} aria-label="Close enlarged image">
            <X size={22} />
          </button>
          <div className="product-image-lightbox__stage">
            <Image src={activeImage.src} alt={activeImage.alt} fill sizes="100vw" priority style={{ objectFit: "contain" }} />
          </div>
          <p>PINCH TO ZOOM · TAP TO CLOSE</p>
        </div>
      )}
    </div>
  );
}
