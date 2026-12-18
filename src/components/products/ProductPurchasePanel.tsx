"use client";

import { useState } from "react";
import { Check, Minus, Plus, ShoppingBag } from "lucide-react";

import { useCart } from "@/components/cart/CartProvider";
import type { ProductConcept } from "@/data/products";

function formatBDT(amount: number) {
  return new Intl.NumberFormat("en-BD", {
    style: "currency",
    currency: "BDT",
    maximumFractionDigits: 0,
  }).format(amount);
}

export default function ProductPurchasePanel({ product }: { product: ProductConcept }) {
  const { addItem } = useCart();
  const [selectedSizeIndex, setSelectedSizeIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);

  const selectedSize = product.sizes[selectedSizeIndex];
  const hasConfirmedSizes = product.sizes.some((size) => size.ml !== null);
  const sizeLabel = selectedSize?.ml ? `${selectedSize.ml} ml` : "To be confirmed";
  const selectedPrice = selectedSize?.price ?? null;
  const priceLabel = selectedPrice === null ? product.price : formatBDT(selectedPrice);
  const unavailable = product.inStock === false;

  function handleAddToBag() {
    addItem({
      slug: product.slug,
      name: product.name,
      category: product.category,
      size: sizeLabel,
      priceBDT: selectedPrice,
    }, quantity);
    setAdded(true);
  }

  return (
    <>
      <div className="product-purchase-panel">
        <div className="product-purchase-panel__price-row">
          <span>PRICE</span>
          <strong>{priceLabel}</strong>
        </div>

        <div className="product-purchase-panel__controls">
          <label htmlFor="product-size">SIZE</label>
          <select
            id="product-size"
            value={selectedSizeIndex}
            disabled={!hasConfirmedSizes}
            onChange={(event) => {
              setSelectedSizeIndex(Number(event.target.value));
              setAdded(false);
            }}
          >
            {product.sizes.map((size, index) => (
              <option key={`${size.ml ?? "pending"}-${index}`} value={index}>
                {size.ml === null ? "Size to be confirmed" : `${size.ml} ml`}
              </option>
            ))}
          </select>

          <span className="product-purchase-panel__quantity-label">QUANTITY</span>
          <div className="product-quantity" aria-label="Choose quantity">
            <button type="button" aria-label="Decrease quantity" disabled={quantity <= 1} onClick={() => { setQuantity((current) => Math.max(1, current - 1)); setAdded(false); }}>
              <Minus size={13} />
            </button>
            <output aria-live="polite">{quantity}</output>
            <button type="button" aria-label="Increase quantity" disabled={quantity >= 99} onClick={() => { setQuantity((current) => Math.min(99, current + 1)); setAdded(false); }}>
              <Plus size={13} />
            </button>
          </div>
        </div>

        <button
          type="button"
          className="gold-button product-purchase-panel__add"
          onClick={handleAddToBag}
          disabled={unavailable}
          aria-live="polite"
        >
          {added ? <><Check size={17} /> ADDED TO BAG</> : <><ShoppingBag size={17} /> {hasConfirmedSizes ? "ADD TO BAG" : "ADD CONCEPT TO BAG"}</>}
        </button>
        <p className="product-purchase-panel__notice">
          {product.inStock === null
            ? "Price, size and availability are pending confirmation. This action saves a concept to your shopping bag only."
            : product.inStock
              ? "Availability and final delivery details are confirmed during checkout."
              : "This fragrance is currently unavailable."}
        </p>
      </div>

      <div className="product-mobile-sticky" aria-label="Quick add to bag">
        <div>
          <span>{product.name}</span>
          <strong>{priceLabel}</strong>
        </div>
        <button type="button" onClick={handleAddToBag} disabled={unavailable}>
          {added ? <Check size={16} /> : <ShoppingBag size={16} />}
          {added ? "ADDED" : "ADD"}
        </button>
      </div>
    </>
  );
}
