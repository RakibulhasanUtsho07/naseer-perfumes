
import {
  Warehouse,
} from "lucide-react";

import AdminEmptyState from "@/components/admin/AdminEmptyState";

export default function AdminInventoryPage() {
  return (
    <div className="admin-page">
      <div className="admin-page-heading">
        <div>
          <span className="admin-eyebrow">
            STOCK CONTROL
          </span>

          <h2>Inventory</h2>

          <p>
            Monitor product stock and inventory levels.
          </p>
        </div>

        <span className="admin-count-badge">
          Backend pending
        </span>
      </div>

      <section className="admin-panel">
        <div className="admin-panel-heading">
          <h3>Inventory Overview</h3>
        </div>

        <AdminEmptyState
          icon={Warehouse}
          title="No inventory data available"
          description="Stock quantities, low-stock alerts and inventory movements will appear after product and inventory APIs are connected."
        />
      </section>
    </div>
  );
}
