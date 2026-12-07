
import {
  ClipboardList,
} from "lucide-react";

import AdminEmptyState from "@/components/admin/AdminEmptyState";

export default function AdminOrdersPage() {
  return (
    <div className="admin-page">
      <div className="admin-page-heading">
        <div>
          <span className="admin-eyebrow">
            ORDER MANAGEMENT
          </span>

          <h2>Orders</h2>

          <p>
            Review and manage customer orders.
          </p>
        </div>

        <span className="admin-count-badge">
          Backend pending
        </span>
      </div>

      <section className="admin-panel">
        <div className="admin-panel-heading">
          <h3>All Orders</h3>
        </div>

        <AdminEmptyState
          icon={ClipboardList}
          title="No order records available"
          description="Customer orders, payment status, delivery status and order history will appear after the order API is connected."
        />
      </section>
    </div>
  );
}
