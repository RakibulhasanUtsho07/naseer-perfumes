"use client";

import { useCallback, useState } from "react";
import { ShoppingBag } from "lucide-react";

import { useCart } from "@/components/cart/CartProvider";
import MiniCartDrawer from "@/components/cart/MiniCartDrawer";

export default function CartTrigger() {
  const [open, setOpen] = useState(false);
  const { itemCount, isHydrated } = useCart();
  const count = isHydrated ? itemCount : 0;
  const closeDrawer = useCallback(() => setOpen(false), []);

  return (
    <>
      <button
        type="button"
        className="cart-trigger"
        onClick={() => setOpen(true)}
        aria-label={`Open shopping bag, ${count} ${count === 1 ? "item" : "items"}`}
        aria-expanded={open}
        aria-controls="mini-cart-title"
      >
        <ShoppingBag size={17} strokeWidth={1.6} />
        <span>Bag</span>
        <span className="cart-trigger__count" aria-live="polite">{count}</span>
      </button>
      <MiniCartDrawer open={open} onClose={closeDrawer} />
    </>
  );
}
