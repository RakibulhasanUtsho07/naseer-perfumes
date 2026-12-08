"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Minus, Plus, ShoppingBag, X } from "lucide-react";

import { useCart } from "@/components/cart/CartProvider";
import { getProductBySlug } from "@/data/products";

type MiniCartDrawerProps = {
  open: boolean;
  onClose: () => void;
};

function formatBDT(amount: number) {
  return new Intl.NumberFormat("en-BD", {
    style: "currency",
    currency: "BDT",
    maximumFractionDigits: 0,
  }).format(amount);
}

export default function MiniCartDrawer({ open, onClose }: MiniCartDrawerProps) {
  const { items, itemCount, subtotal, hasUnpricedItems, isHydrated, updateQuantity } = useCart();
  const reduceMotion = Boolean(useReducedMotion());
  const drawerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = "hidden";
    const focusFrame = window.requestAnimationFrame(() => drawerRef.current?.querySelector<HTMLElement>("button")?.focus());
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = drawerRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])',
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
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      previouslyFocused?.focus();
    };
  }, [open, onClose]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <motion.button
            type="button"
            className="mini-cart-backdrop"
            aria-label="Close shopping bag"
            onClick={onClose}
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0 }}
          />
          <motion.aside
            ref={drawerRef}
            className="mini-cart-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mini-cart-title"
            initial={reduceMotion ? false : { x: "100%" }}
            animate={{ x: 0 }}
            exit={reduceMotion ? undefined : { x: "100%" }}
            transition={{ duration: reduceMotion ? 0 : 0.36, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="mini-cart-header">
              <div>
                <span>THE NASEER EXPERIENCE</span>
                <h2 id="mini-cart-title">Your bag <em>({isHydrated ? itemCount : 0})</em></h2>
              </div>
              <button type="button" onClick={onClose} aria-label="Close bag">
                <X size={19} />
              </button>
            </div>

            {!isHydrated ? (
              <p className="mini-cart-empty">Preparing your bag…</p>
            ) : items.length === 0 ? (
              <div className="mini-cart-empty">
                <ShoppingBag size={32} />
                <p>Your bag is waiting for a signature scent.</p>
                <Link href="/collection" onClick={onClose}>EXPLORE THE COLLECTION <ArrowRight size={14} /></Link>
              </div>
            ) : (
              <>
                <div className="mini-cart-items">
                  {items.map((item) => {
                    const product = getProductBySlug(item.slug);
                    const image = product?.images[0];
                    return (
                      <article className="mini-cart-item" key={item.slug}>
                        <Link href={`/products/${item.slug}`} className="mini-cart-item__image" onClick={onClose}>
                          {image ? <Image src={image.src} alt={image.alt} fill sizes="88px" /> : <span>N.</span>}
                        </Link>
                        <div className="mini-cart-item__content">
                          <small>{item.category}</small>
                          <Link href={`/products/${item.slug}`} onClick={onClose}>{item.name}</Link>
                          <span>{item.size}</span>
                          <div className="mini-cart-item__bottom">
                            <div className="mini-cart-quantity" aria-label={`Quantity for ${item.name}`}>
                              <button type="button" aria-label={`Decrease ${item.name} quantity`} disabled={item.quantity <= 1} onClick={() => updateQuantity(item.slug, item.quantity - 1)}><Minus size={11} /></button>
                              <span>{item.quantity}</span>
                              <button type="button" aria-label={`Increase ${item.name} quantity`} disabled={item.quantity >= 99} onClick={() => updateQuantity(item.slug, item.quantity + 1)}><Plus size={11} /></button>
                            </div>
                            <strong>{item.priceBDT === null ? "Price TBC" : formatBDT(item.priceBDT * item.quantity)}</strong>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>

                <div className="mini-cart-summary">
                  <div><span>SUBTOTAL</span><strong>{hasUnpricedItems ? "To be confirmed" : formatBDT(subtotal)}</strong></div>
                  <p>Delivery and final pricing will be confirmed before checkout.</p>
                  <Link href="/cart" className="mini-cart-view-button" onClick={onClose}>VIEW SHOPPING BAG <ArrowRight size={15} /></Link>
                  <button type="button" className="mini-cart-continue" onClick={onClose}>CONTINUE EXPLORING</button>
                </div>
              </>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>,
    document.body,
  );
}
