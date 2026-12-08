"use client";

import Link from "next/link";
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";

import { useCart } from "@/components/cart/CartProvider";

function formatBDT(amount: number) {
  return new Intl.NumberFormat("en-BD", {
    style: "currency",
    currency: "BDT",
    maximumFractionDigits: 0,
  }).format(amount);
}

export default function CartPage() {
  const {
    items,
    itemCount,
    subtotal,
    hasUnpricedItems,
    isHydrated,
    removeItem,
    updateQuantity,
    clearCart,
  } = useCart();

  if (!isHydrated) {
    return (
      <main className="cart-page">
        <div className="container-shell cart-loading">
          Loading your shopping bag...
        </div>
      </main>
    );
  }

  if (items.length === 0) {
    return (
      <main className="cart-page">
        <div className="container-shell cart-empty">
          <ShoppingBag size={42} />

          <span className="section-kicker">YOUR SHOPPING BAG</span>

          <h1>Your Bag Is Empty.</h1>

          <p>
            Explore our fragrance concepts and discover your signature scent.
          </p>

          <Link href="/#collection" className="gold-button">
            Explore Collection
            <ArrowRight size={16} />
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="cart-page">
      <div className="container-shell">
        <div className="cart-heading">
          <span className="section-kicker">NASEER PERFUMES</span>

          <h1>
            Your Shopping <em>Bag.</em>
          </h1>

          <p>
            {itemCount} {itemCount === 1 ? "item" : "items"} in your bag
          </p>
        </div>

        <div className="cart-layout">
          {/* Cart products */}
          <section className="cart-items-section">
            <div className="cart-section-heading">
              <h2>Selected Items</h2>

              <button
                type="button"
                className="cart-clear-button"
                onClick={clearCart}
              >
                Clear bag
              </button>
            </div>

            {items.map((item) => (
              <article key={item.slug} className="cart-product-row">
                <div className="cart-product-mark">
                  <span>N.</span>
                  <small>PERFUMES</small>
                </div>

                <div className="cart-product-info">
                  <span className="cart-product-category">{item.category}</span>

                  <Link
                    href={`/products/${item.slug}`}
                    className="cart-product-name"
                  >
                    {item.name}
                  </Link>

                  <span className="cart-product-size">Size: {item.size}</span>

                  <span className="cart-product-price">
                    {item.priceBDT === null
                      ? "Price to be confirmed"
                      : formatBDT(item.priceBDT)}
                  </span>

                  <div className="cart-quantity">
                    <button
                      type="button"
                      aria-label={`Decrease ${item.name} quantity`}
                      disabled={item.quantity <= 1}
                      onClick={() =>
                        updateQuantity(item.slug, item.quantity - 1)
                      }
                    >
                      <Minus size={13} />
                    </button>

                    <span>{item.quantity}</span>

                    <button
                      type="button"
                      aria-label={`Increase ${item.name} quantity`}
                      disabled={item.quantity >= 99}
                      onClick={() =>
                        updateQuantity(item.slug, item.quantity + 1)
                      }
                    >
                      <Plus size={13} />
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  className="cart-remove-button"
                  aria-label={`Remove ${item.name}`}
                  onClick={() => removeItem(item.slug)}
                >
                  <Trash2 size={17} />
                </button>
              </article>
            ))}
          </section>

          {/* Order summary */}
          <aside className="cart-summary">
            <h2>Order Summary</h2>

            <div className="cart-summary-row">
              <span>Items ({itemCount})</span>
              <strong>{hasUnpricedItems ? "To be confirmed" : formatBDT(subtotal)}</strong>
            </div>

            <div className="cart-summary-row">
              <span>Delivery</span>
              <strong>To be confirmed</strong>
            </div>

            <div className="cart-summary-divider" />

            <div className="cart-summary-total">
              <span>Subtotal</span>

              <strong>
                {hasUnpricedItems ? "To be confirmed" : formatBDT(subtotal)}
              </strong>
            </div>

            <Link href="/checkout" className="gold-button cart-checkout-button">
              Continue to Checkout
              <ArrowRight size={16} />
            </Link>

            <p className="cart-summary-notice">
              Product prices, delivery charges and checkout will be enabled
              after the official catalogue is finalized.
            </p>

            <Link href="/#collection" className="cart-continue-link">
              Continue exploring
            </Link>
          </aside>
        </div>
      </div>
    </main>
  );
}
