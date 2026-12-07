
import Link from "next/link";
import { Plus, Package } from "lucide-react";

import AdminEmptyState from "@/components/admin/AdminEmptyState";

export default function AdminProductsPage() {
  return (
    <div className="admin-page">

      <div className="admin-page-heading">
        <div>
          <span className="admin-eyebrow">
            CATALOGUE MANAGEMENT
          </span>

          <h2>Products</h2>

          <p>
            Manage perfume products, descriptions,
            pricing and product information.
          </p>
        </div>

        <Link
          href="/admin/products/new"
          className="admin-primary-button"
        >
          <Plus size={17} />
          Add Product
        </Link>
      </div>

      <section className="admin-panel">
        <div className="admin-panel-heading">
          <div>
            <h3>Product Catalogue</h3>

            <p>
              Official product catalogue will appear here.
            </p>
          </div>

          <span className="admin-count-badge">
            Not connected
          </span>
        </div>

        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>PRODUCT</th>
                <th>CATEGORY</th>
                <th>PRICE</th>
                <th>STOCK</th>
                <th>STATUS</th>
              </tr>
            </thead>

            <tbody>
              <tr>
                <td colSpan={5}>
                  <AdminEmptyState
                    icon={Package}
                    title="No products connected"
                    description="Connect the product API or create your first product through the product form."
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

    </div>
  );
}
