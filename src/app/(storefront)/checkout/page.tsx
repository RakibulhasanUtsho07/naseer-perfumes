
"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  MapPin,
  Package,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Wallet,
} from "lucide-react";

import { useCart } from "@/components/cart/CartProvider";

type PaymentMethod = "cod" | "bkash" | "nagad" | "card";

const paymentMethods: {
  id: PaymentMethod;
  name: string;
  description: string;
  icon: typeof Wallet;
}[] = [
  {
    id: "cod",
    name: "Cash on Delivery",
    description: "Selection only; order submission is not connected.",
    icon: Package,
  },
  {
    id: "bkash",
    name: "bKash",
    description: "Gateway not connected; no payment is processed.",
    icon: Wallet,
  },
  {
    id: "nagad",
    name: "Nagad",
    description: "Gateway not connected; no payment is processed.",
    icon: Wallet,
  },
  {
    id: "card",
    name: "Debit / Credit Card",
    description: "Card gateway not connected; no payment is processed.",
    icon: CreditCard,
  },
];

const divisions = [
  "Dhaka",
  "Chattogram",
  "Rajshahi",
  "Khulna",
  "Barishal",
  "Sylhet",
  "Rangpur",
  "Mymensingh",
];

function formatBDT(amount: number) {
  return new Intl.NumberFormat("en-BD", {
    style: "currency",
    currency: "BDT",
    maximumFractionDigits: 0,
  }).format(amount);
}

export default function CheckoutPage() {
  const {
    items,
    itemCount,
    subtotal,
    hasUnpricedItems,
    isHydrated,
  } = useCart();

  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>("cod");

  const [deliveryArea, setDeliveryArea] =
    useState("inside-dhaka");

  const [reviewed, setReviewed] = useState(false);

  function handleReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setReviewed(true);
  }

  if (!isHydrated) {
    return (
      <main className="checkout-page">
        <div className="container-shell checkout-loading">
          Preparing your checkout...
        </div>
      </main>
    );
  }

  if (items.length === 0) {
    return (
      <main className="checkout-page">
        <div className="container-shell checkout-empty">
          <ShoppingBag size={42} />

          <span className="section-kicker">
            NASEER PERFUMES
          </span>

          <h1>Your Bag Is Empty.</h1>

          <p>
            Add a fragrance to your bag before proceeding
            to checkout.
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
    <main className="checkout-page">
      <div className="container-shell">

        {/* Page heading */}
        <div className="checkout-heading">
          <Link href="/cart" className="checkout-back-link">
            <ArrowLeft size={15} />
            BACK TO SHOPPING BAG
          </Link>

          <span className="section-kicker">
            NASEER PERFUMES
          </span>

          <h1>
            Complete Your <em>Experience.</em>
          </h1>

          <p>
            Provide your delivery information and
            preferred payment method.
          </p>
        </div>

        <form
          className="checkout-layout"
          onSubmit={handleReview}
        >

          {/* LEFT: CUSTOMER INFORMATION */}
          <div className="checkout-form-column">

            {/* Contact information */}
            <section className="checkout-panel">
              <div className="checkout-panel-heading">
                <div className="checkout-step-number">01</div>

                <div>
                  <h2>Contact Information</h2>
                  <p>Your contact details for order updates.</p>
                </div>
              </div>

              <div className="checkout-fields">

                <div className="checkout-field">
                  <label htmlFor="customer-name">
                    Full Name <span>*</span>
                  </label>

                  <input
                    id="customer-name"
                    name="customerName"
                    type="text"
                    placeholder="Enter your full name"
                    autoComplete="name"
                    required
                  />
                </div>

                <div className="checkout-fields-grid">

                  <div className="checkout-field">
                    <label htmlFor="customer-phone">
                      Phone Number <span>*</span>
                    </label>

                    <input
                      id="customer-phone"
                      name="phone"
                      type="tel"
                      placeholder="01XXXXXXXXX"
                      autoComplete="tel"
                      inputMode="tel"
                      minLength={11}
                      maxLength={14}
                      required
                    />
                  </div>

                  <div className="checkout-field">
                    <label htmlFor="customer-email">
                      Email Address
                    </label>

                    <input
                      id="customer-email"
                      name="email"
                      type="email"
                      placeholder="example@email.com"
                      autoComplete="email"
                    />
                  </div>

                </div>
              </div>
            </section>

            {/* Delivery address */}
            <section className="checkout-panel">
              <div className="checkout-panel-heading">
                <div className="checkout-step-number">02</div>

                <div>
                  <h2>Delivery Address</h2>
                  <p>Where should we deliver your order?</p>
                </div>

                <MapPin size={19} className="checkout-heading-icon" />
              </div>

              <div className="checkout-fields">

                <div className="checkout-fields-grid">

                  <div className="checkout-field">
                    <label htmlFor="division">
                      Division <span>*</span>
                    </label>

                    <select
                      id="division"
                      name="division"
                      defaultValue=""
                      required
                    >
                      <option value="" disabled>
                        Select division
                      </option>

                      {divisions.map((division) => (
                        <option key={division} value={division}>
                          {division}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="checkout-field">
                    <label htmlFor="district">
                      District <span>*</span>
                    </label>

                    <input
                      id="district"
                      name="district"
                      type="text"
                      placeholder="Enter district"
                      autoComplete="address-level2"
                      required
                    />
                  </div>

                </div>

                <div className="checkout-fields-grid">

                  <div className="checkout-field">
                    <label htmlFor="upazila">
                      Upazila / Thana <span>*</span>
                    </label>

                    <input
                      id="upazila"
                      name="upazila"
                      type="text"
                      placeholder="Enter upazila or thana"
                      required
                    />
                  </div>

                  <div className="checkout-field">
                    <label htmlFor="postal-code">
                      Postal Code
                    </label>

                    <input
                      id="postal-code"
                      name="postalCode"
                      type="text"
                      placeholder="Postal code"
                      autoComplete="postal-code"
                    />
                  </div>

                </div>

                <div className="checkout-field">
                  <label htmlFor="street-address">
                    House, Road and Area <span>*</span>
                  </label>

                  <textarea
                    id="street-address"
                    name="address"
                    placeholder="House number, road, area and nearby landmark"
                    rows={3}
                    autoComplete="street-address"
                    required
                  />
                </div>

                <div className="checkout-field">
                  <label htmlFor="delivery-note">
                    Delivery Note
                  </label>

                  <textarea
                    id="delivery-note"
                    name="deliveryNote"
                    placeholder="Optional delivery instructions"
                    rows={2}
                  />
                </div>
              </div>
            </section>

            {/* Delivery area */}
            <section className="checkout-panel">
              <div className="checkout-panel-heading">
                <div className="checkout-step-number">03</div>

                <div>
                  <h2>Delivery Method</h2>
                  <p>Select your delivery area.</p>
                </div>

                <Truck size={19} className="checkout-heading-icon" />
              </div>

              <div className="delivery-options">

                <label
                  className={`delivery-option ${
                    deliveryArea === "inside-dhaka"
                      ? "delivery-option--active"
                      : ""
                  }`}
                >
                  <input
                    type="radio"
                    name="deliveryArea"
                    value="inside-dhaka"
                    checked={deliveryArea === "inside-dhaka"}
                    onChange={() => setDeliveryArea("inside-dhaka")}
                  />

                  <span>
                    <strong>Inside Dhaka</strong>
                    <small>Delivery charge to be confirmed</small>
                  </span>
                </label>

                <label
                  className={`delivery-option ${
                    deliveryArea === "outside-dhaka"
                      ? "delivery-option--active"
                      : ""
                  }`}
                >
                  <input
                    type="radio"
                    name="deliveryArea"
                    value="outside-dhaka"
                    checked={deliveryArea === "outside-dhaka"}
                    onChange={() => setDeliveryArea("outside-dhaka")}
                  />

                  <span>
                    <strong>Outside Dhaka</strong>
                    <small>Delivery charge to be confirmed</small>
                  </span>
                </label>

              </div>
            </section>

            {/* Payment method */}
            <section className="checkout-panel">
              <div className="checkout-panel-heading">
                <div className="checkout-step-number">04</div>

                <div>
                  <h2>Payment Method</h2>
                  <p>Choose your preferred payment option.</p>
                </div>

                <CreditCard
                  size={19}
                  className="checkout-heading-icon"
                />
              </div>

              <div className="payment-options">

                {paymentMethods.map((method) => {
                  const Icon = method.icon;
                  const selected = paymentMethod === method.id;

                  return (
                    <label
                      key={method.id}
                      className={`payment-option ${
                        selected ? "payment-option--active" : ""
                      }`}
                    >
                      <input
                        type="radio"
                        name="paymentMethod"
                        value={method.id}
                        checked={selected}
                        onChange={() => {
                          setPaymentMethod(method.id);
                          setReviewed(false);
                        }}
                      />

                      <span className="payment-option-icon">
                        <Icon size={19} />
                      </span>

                      <span className="payment-option-content">
                        <strong>{method.name}</strong>
                        <small>{method.description}</small>
                      </span>

                      {selected && (
                        <CheckCircle2
                          size={18}
                          className="payment-selected-icon"
                        />
                      )}
                    </label>
                  );
                })}

              </div>

              <p className="payment-security-note">
                <ShieldCheck size={15} />
                Payment options are shown for preview only. No payment is processed.
              </p>
            </section>

            {/* Review form */}
            <section className="checkout-review-area">

              <button
                type="submit"
                className="gold-button checkout-review-button"
              >
                Review Checkout Details
                <ArrowRight size={16} />
              </button>

              {reviewed && (
                <div className="checkout-review-success" role="status">
                  <CheckCircle2 size={18} />

                  <span>
                    Required fields are complete. This is a
                    frontend preview only; no order has been
                    submitted or personal information sent.
                  </span>
                </div>
              )}

              <p className="checkout-disclaimer">
                Order placement will become available after
                product pricing, inventory, delivery charges
                and backend integration are configured.
              </p>

            </section>

          </div>

          {/* RIGHT: ORDER SUMMARY */}
          <aside className="checkout-summary">

            <div className="checkout-summary-heading">
              <h2>Your Order</h2>

              <span>{itemCount} ITEMS</span>
            </div>

            <div className="checkout-order-items">

              {items.map((item) => (
                <div
                  key={item.slug}
                  className="checkout-order-item"
                >
                  <div className="checkout-item-mark">
                    <span>N.</span>
                  </div>

                  <div className="checkout-item-details">
                    <Link href={`/products/${item.slug}`}>
                      {item.name}
                    </Link>

                    <small>
                      Qty: {item.quantity}
                    </small>
                  </div>

                  <strong className="checkout-item-price">
                    {item.priceBDT === null
                      ? "TBC"
                      : formatBDT(
                          item.priceBDT * item.quantity
                        )}
                  </strong>
                </div>
              ))}

            </div>

            <div className="checkout-summary-divider" />

            <div className="checkout-summary-row">
              <span>Subtotal</span>

              <strong>
                {hasUnpricedItems
                  ? "To be confirmed"
                  : formatBDT(subtotal)}
              </strong>
            </div>

            <div className="checkout-summary-row">
              <span>Delivery</span>

              <strong>To be confirmed</strong>
            </div>

            <div className="checkout-summary-divider" />

            <div className="checkout-summary-total">
              <span>Total</span>

              <strong>
                To be confirmed
              </strong>
            </div>

            <div className="checkout-summary-security">
              <ShieldCheck size={17} />

              <p>
                Payment processing is not active in this preview. No payment details are collected here.
              </p>
            </div>

            <Link
              href="/cart"
              className="checkout-edit-cart"
            >
              <ArrowLeft size={14} />
              Edit Shopping Bag
            </Link>

          </aside>

        </form>
      </div>
    </main>
  );
}
