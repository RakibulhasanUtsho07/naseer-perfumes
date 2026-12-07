
"use client";

import Link from "next/link";
import { ShoppingBag } from "lucide-react";

import { useCart } from "@/components/cart/CartProvider";

export default function CartNavLink({
  onNavigate,
}: {
  onNavigate?: () => void;
}) {
  const { itemCount, isHydrated } = useCart();

  return (
    <Link
      href="/cart"
      className="cart-nav-link"
      onClick={onNavigate}
      aria-label={`Shopping bag with ${
        isHydrated ? itemCount : 0
      } items`}
    >
      <ShoppingBag size={17} />

      <span>Bag</span>

      <span className="cart-nav-count">
        {isHydrated ? itemCount : 0}
      </span>
    </Link>
  );
}
