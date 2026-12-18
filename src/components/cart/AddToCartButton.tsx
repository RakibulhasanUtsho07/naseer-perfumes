"use client";

import { useState } from "react";
import { Check, ShoppingBag } from "lucide-react";

import {
  useCart,
  type CartProduct,
} from "@/components/cart/CartProvider";

export default function AddToCartButton({
  product,
  iconOnly = false,
}: {
  product: CartProduct;
  iconOnly?: boolean;
}) {
  const { addItem } = useCart();
  const [added, setAdded] = useState(false);

  function handleAddToCart() {
    addItem(product);
    setAdded(true);
  }

  const label = added
    ? "Added to Bag"
    : product.priceBDT === null
      ? "Add Concept to Bag"
      : "Add to Bag";

  return (
    <button
      type="button"
      className={"gold-button add-to-cart-button" + (iconOnly ? " add-to-cart-button--icon" : "")}
      onClick={handleAddToCart}
      aria-live="polite"
      aria-label={iconOnly ? (added ? "Added " + product.name + " to bag" : "Add " + product.name + " to bag") : undefined}
      title={iconOnly ? label : undefined}
    >
      {added ? <Check size={15} aria-hidden="true" /> : <ShoppingBag size={15} aria-hidden="true" />}
      <span className={iconOnly ? "sr-only" : undefined}>{label}</span>
    </button>
  );
}
