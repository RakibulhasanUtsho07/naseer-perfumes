
import Link from "next/link";

import {
  ShoppingBag,
  Package,
  Users,
  Banknote,
  ClipboardList,
  ArrowUpRight,
  Warehouse,
} from "lucide-react";

import AdminEmptyState from "@/components/admin/AdminEmptyState";

const metrics = [
  {
    label: "Total Revenue",
    value: "—",
    note: "Awaiting sales data",
    icon: Banknote,
  },
  {
    label: "Total Orders",
    value: "—",
    note: "Awaiting order data",
    icon: ShoppingBag,
  },
  {
    label: "Total Products",
    value: "—",
    note: "Awaiting catalogue data",
    icon: Package,
  },
  {
    label: "Total Customers",
    value: "—",
    note: "Awaiting customer data",
    icon: Users,
  },
];

const setupItems = [
  {
    title: "Configure product catalogue",
    description: "Add your official perfume products.",
    href: "/admin/products",
    icon: Package,
  },
  {
    title: "Review order management",
    description: "Connect your order workflow.",
    href: "/admin/orders",
    icon: ClipboardList,
  },
  {
    title: "Configure inventory",
    description: "Prepare product stock management.",
    href: "/admin/inventory",
    icon: Warehouse,
  },
  {
    title: "Review customer management",
    description: "Prepare customer profiles and purchase history.",
    href: "/admin/customers",
    icon: Users,
  },
];

export default function AdminDashboard() {
  return (
    <div className="admin-page">

      {/* Welcome Section */}
      <section className="admin-welcome">
        <div>
          <span className="admin-eyebrow">
            STORE OVERVIEW
          </span>

          <h2>
            Welcome to your <em>workspace.</em>
          </h2>

          <p>
            Manage the Naseer Perfumes store from one
            central workspace.
          </p>
        </div>

        <span className="admin-connection-status">
          <span />
          Backend not connected
        </span>
      </section>

      {/* Overview Metrics */}
      <section className="admin-metrics-grid">
        {metrics.map((metric) => {
          const Icon = metric.icon;

          return (
            <article
              key={metric.label}
              className="admin-metric-card"
            >
              <div className="admin-metric-top">
                <span>{metric.label}</span>

                <div className="admin-metric-icon">
                  <Icon size={19} />
                </div>
              </div>

              <strong className="admin-metric-value">
                {metric.value}
              </strong>

              <span className="admin-metric-note">
                {metric.note}
              </span>
            </article>
          );
        })}
      </section>

      {/* Dashboard Sections */}
      <div className="admin-dashboard-grid">

        {/* Recent Orders */}
        <section className="admin-panel">
          <div className="admin-panel-heading">
            <div>
              <span className="admin-eyebrow">
                STORE ACTIVITY
              </span>

              <h3>Recent Orders</h3>
            </div>

            <Link href="/admin/orders">
              View orders
              <ArrowUpRight size={15} />
            </Link>
          </div>

          <AdminEmptyState
            icon={ShoppingBag}
            title="No order data available"
            description="Orders will appear here when the backend order management system is connected."
          />
        </section>

        {/* Store Setup */}
        <section className="admin-panel">
          <div className="admin-panel-heading">
            <div>
              <span className="admin-eyebrow">
                GETTING STARTED
              </span>

              <h3>Store Setup</h3>
            </div>
          </div>

          <div className="admin-setup-list">
            {setupItems.map((item) => {
              const Icon = item.icon;

              return (
                <Link
                  href={item.href}
                  key={item.title}
                  className="admin-setup-item"
                >
                  <div className="admin-setup-icon">
                    <Icon size={18} />
                  </div>

                  <div>
                    <strong>{item.title}</strong>
                    <small>{item.description}</small>
                  </div>

                  <ArrowUpRight size={15} />
                </Link>
              );
            })}
          </div>
        </section>

      </div>

      {/* Preview Notice */}
      <div className="admin-preview-notice">
        <strong>Frontend Preview</strong>

        <p>
          This dashboard currently has no live product,
          order, customer or revenue data. Connect the
          backend API and admin authentication to enable
          real store management.
        </p>
      </div>

    </div>
  );
}
