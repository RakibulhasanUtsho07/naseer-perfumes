
"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ImagePlus,
  Save,
  CheckCircle2,
} from "lucide-react";

export default function NewProductPage() {
  const [message, setMessage] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setMessage(
      "Form validation successful. No product was saved because the backend API is not connected."
    );
  }

  return (
    <div className="admin-page">

      <div className="admin-page-heading">
        <div>
          <span className="admin-eyebrow">
            PRODUCT CATALOGUE
          </span>

          <h2>Add New Product</h2>

          <p>
            Enter the official information for a perfume product.
          </p>
        </div>

        <Link
          href="/admin/products"
          className="admin-secondary-button"
        >
          <ArrowLeft size={16} />
          Back to Products
        </Link>
      </div>

      <form
        className="admin-product-form"
        onSubmit={handleSubmit}
      >

        <section className="admin-form-panel">
          <div className="admin-form-heading">
            <h3>Basic Information</h3>

            <p>
              Provide the main product details.
            </p>
          </div>

          <div className="admin-form-grid">

            <div className="admin-form-field admin-form-field--full">
              <label htmlFor="product-name">
                Product Name *
              </label>

              <input
                id="product-name"
                name="name"
                type="text"
                placeholder="Enter perfume name"
                required
              />
            </div>

            <div className="admin-form-field">
              <label htmlFor="product-category">
                Category *
              </label>

              <select
                id="product-category"
                name="category"
                defaultValue=""
                required
              >
                <option value="" disabled>
                  Select category
                </option>

                <option value="Warm & Amber">
                  Warm & Amber
                </option>

                <option value="Fresh & Aquatic">
                  Fresh & Aquatic
                </option>

                <option value="Floral & Woody">
                  Floral & Woody
                </option>

                <option value="Other">
                  Other
                </option>
              </select>
            </div>

            <div className="admin-form-field">
              <label htmlFor="product-size">
                Bottle Size *
              </label>

              <input
                id="product-size"
                name="size"
                type="text"
                placeholder="e.g. 50ml"
                required
              />
            </div>

            <div className="admin-form-field">
              <label htmlFor="product-price">
                Price (BDT) *
              </label>

              <input
                id="product-price"
                name="price"
                type="number"
                min="0"
                step="1"
                placeholder="Enter price"
                required
              />
            </div>

            <div className="admin-form-field">
              <label htmlFor="product-stock">
                Initial Stock *
              </label>

              <input
                id="product-stock"
                name="stock"
                type="number"
                min="0"
                step="1"
                placeholder="Enter stock quantity"
                required
              />
            </div>

            <div className="admin-form-field admin-form-field--full">
              <label htmlFor="product-description">
                Description *
              </label>

              <textarea
                id="product-description"
                name="description"
                rows={4}
                placeholder="Describe the perfume and its character..."
                required
              />
            </div>

          </div>
        </section>

        <section className="admin-form-panel">
          <div className="admin-form-heading">
            <h3>Fragrance Notes</h3>

            <p>
              Describe the fragrance composition.
            </p>
          </div>

          <div className="admin-form-grid">

            <div className="admin-form-field">
              <label htmlFor="top-notes">
                Top Notes
              </label>

              <input
                id="top-notes"
                name="topNotes"
                placeholder="e.g. Citrus"
              />
            </div>

            <div className="admin-form-field">
              <label htmlFor="heart-notes">
                Heart Notes
              </label>

              <input
                id="heart-notes"
                name="heartNotes"
                placeholder="e.g. Rose"
              />
            </div>

            <div className="admin-form-field admin-form-field--full">
              <label htmlFor="base-notes">
                Base Notes
              </label>

              <input
                id="base-notes"
                name="baseNotes"
                placeholder="e.g. Amber and Woods"
              />
            </div>

          </div>
        </section>

        <section className="admin-form-panel">
          <div className="admin-form-heading">
            <h3>Product Media</h3>

            <p>
              Product image upload will be connected to
              the media storage service later.
            </p>
          </div>

          <div className="admin-image-placeholder">
            <ImagePlus size={29} />

            <strong>Product image upload</strong>

            <span>
              Cloudinary integration required
            </span>
          </div>
        </section>

        {message && (
          <div className="admin-form-message" role="status">
            <CheckCircle2 size={18} />
            <span>{message}</span>
          </div>
        )}

        <div className="admin-form-actions">

          <Link
            href="/admin/products"
            className="admin-secondary-button"
          >
            Cancel
          </Link>

          <button
            type="submit"
            className="admin-primary-button"
          >
            <Save size={16} />
            Validate Product Details
          </button>

        </div>

      </form>

    </div>
  );
}
