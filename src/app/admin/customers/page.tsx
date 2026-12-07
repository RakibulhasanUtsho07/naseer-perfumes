
import {
  Users,
} from "lucide-react";

import AdminEmptyState from "@/components/admin/AdminEmptyState";

export default function AdminCustomersPage() {
  return (
    <div className="admin-page">
      <div className="admin-page-heading">
        <div>
          <span className="admin-eyebrow">
            CUSTOMER MANAGEMENT
          </span>

          <h2>Customers</h2>

          <p>
            Manage customer profiles and purchase history.
          </p>
        </div>

        <span className="admin-count-badge">
          Backend pending
        </span>
      </div>

      <section className="admin-panel">
        <div className="admin-panel-heading">
          <h3>Customer Directory</h3>
        </div>

        <AdminEmptyState
          icon={Users}
          title="No customer records available"
          description="Registered customers, contact details and order history will appear after authentication and customer APIs are connected."
        />
      </section>
    </div>
  );
}
