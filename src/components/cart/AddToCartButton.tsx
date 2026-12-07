
"use client";

import { useState } from "react";
import { Check, ShoppingBag } from "lucide-react";

import {
  useCart,
  type CartProduct,
} from "@/components/cart/CartProvider";

export default function AddToCartButton({
  product,
}: {
  product: CartProduct;
}) {
  const { addItem } = useCart();
  const [added, setAdded] = useState(false);

  function handleAddToCart() {
    addItem(product);
    setAdded(true);
  }

  return (
    <button
      type="button"
      className="gold-button add-to-cart-button"
      onClick={handleAddToCart}
      aria-live="polite"
    >
      {added ? (
        <>
          <Check size={17} />
          Added to Bag
        </>
      ) : (
        <>
          <ShoppingBag size={17} />
          {product.priceBDT === null
            ? "Add Concept to Bag"
            : "Add to Bag"}
        </>
      )}
    </button>
  );
}
