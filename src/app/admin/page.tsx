"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import {
  ArrowUpRight, Banknote, ShoppingBag, Package, Users, ClipboardList,
  Warehouse, RefreshCw, Percent, Star, FileText, BarChart3,
} from "lucide-react";
import { useAdminAuth } from "@/components/admin/AdminAuthProvider";
import { AdminNotice, AdminLoading, AdminPageIntro, AdminStatus, formatMoney, formatDate } from "@/components/admin/AdminDataUI";

type Overview = {
  summary: {
    orderCount: number;
    deliveredOrders: number;
    cancelledOrders: number;
    openOrders: number;
    newCustomers: number;
    collectedRevenuePaisa: number;
  };
  ordersByDay: Array<{ date: string; orders: number; collectedRevenuePaisa: number }>;
};
type CountList = {
  pagination: { total: number };
  products?: Array<{ id: string; name_en: string; slug: string }>;
  customers?: Array<{ id: string }>;
};
type OrderList = {
  orders: Array<{ id: string; orderNumber: string; customerName: string; status: string; totalPaisa: string; createdAt: string }>;
  pagination: { total: number };
};

const cards = [
  { label: "Revenue collected", key: "revenue", note: "Paid payment records only", icon: Banknote, accent: "gold" },
  { label: "Total orders", key: "orders", note: "Orders in the last 30 days", icon: ShoppingBag, accent: "blue" },
  { label: "Products", key: "products", note: "Current catalogue count", icon: Package, accent: "green" },
  { label: "Customers", key: "customers", note: "Registered customer count", icon: Users, accent: "violet" },
];

const setup = [
  { title: "Manage products", description: "Catalogue, variants, media and stock.", href: "/admin/products", icon: Package },
  { title: "Manage fulfilment", description: "Review orders and update delivery status.", href: "/admin/orders", icon: ClipboardList },
  { title: "Control inventory", description: "Track on-hand and reserved stock.", href: "/admin/inventory", icon: Warehouse },
  { title: "Manage promotions", description: "Create and maintain coupon campaigns.", href: "/admin/coupons", icon: Percent },
  { title: "Moderate reviews", description: "Review customer feedback and approvals.", href: "/admin/reviews", icon: Star },
  { title: "Store content", description: "Manage pages and homepage banners.", href: "/admin/content", icon: FileText },
  { title: "View analytics", description: "Explore sales and operational reporting.", href: "/admin/analytics", icon: BarChart3 },
];

const stagger: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.075, delayChildren: 0.04 } },
};
const reveal: Variants = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.36, ease: "easeOut" } },
};

export default function AdminDashboard() {
  const { request } = useAdminAuth();
  const shouldReduceMotion = Boolean(useReducedMotion());
  const [overview, setOverview] = useState<Overview | null>(null);
  const [orders, setOrders] = useState<OrderList["orders"]>([]);
  const [products, setProducts] = useState(0);
  const [customers, setCustomers] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const to = new Date().toISOString().slice(0, 10);
      const from = new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10);
      const [analytics, orderList, productList, customerList] = await Promise.all([
        request<Overview>("/admin/analytics/overview?" + new URLSearchParams({ from, to })),
        request<OrderList>("/admin/orders?page=1&limit=5"),
        request<CountList>("/admin/catalog/products?page=1&limit=1"),
        request<CountList>("/admin/customers?page=1&limit=1"),
      ]);
      setOverview(analytics);
      setOrders(orderList.orders);
      setProducts(productList.pagination.total);
      setCustomers(customerList.pagination.total);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Dashboard data could not be loaded.");
    } finally {
      setBusy(false);
    }
  }, [request]);

  useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  const values = {
    revenue: overview ? formatMoney(overview.summary.collectedRevenuePaisa) : "—",
    orders: overview?.summary.orderCount.toLocaleString() ?? "—",
    products: products.toLocaleString(),
    customers: customers.toLocaleString(),
  };
  const chartDays = overview?.ordersByDay.slice(-7) ?? [];
  const chartMaximum = Math.max(1, ...chartDays.map((day) => day.orders));
  const chartTotal = chartDays.reduce((total, day) => total + day.orders, 0);

  return (
    <div className="admin-page admin-dashboard">
      <motion.div
        className="admin-dashboard-intro"
        initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.42, ease: "easeOut" }}
      >
        <AdminPageIntro
          eyebrow="STORE OVERVIEW"
          title="Your store, in focus."
          description="A clear view of your Naseer Perfumes operations, from orders and revenue to the work that keeps your store moving."
          action={<button className="admin-action-button admin-refresh-button" onClick={() => void load()} disabled={busy}><RefreshCw size={14} className={busy ? "admin-refresh-icon" : ""} />{busy ? "Refreshing" : "Refresh data"}</button>}
        />
      </motion.div>

      {error && <AdminNotice tone="error">{error}</AdminNotice>}

      {busy ? (
        <AdminLoading label="Loading live store metrics…" />
      ) : (
        <motion.section
          className="admin-metrics-grid"
          variants={stagger}
          initial={shouldReduceMotion ? false : "hidden"}
          animate="visible"
          aria-label="Store performance metrics"
        >
          {cards.map((metric) => {
            const Icon = metric.icon;
            return (
              <motion.article
                key={metric.key}
                className={"admin-metric-card admin-metric-card--live admin-metric-card--" + metric.accent}
                variants={reveal}
                whileHover={shouldReduceMotion ? undefined : { y: -5, transition: { duration: 0.18 } }}
              >
                <div className="admin-metric-top">
                  <span>{metric.label}</span>
                  <div className="admin-metric-icon"><Icon size={18} strokeWidth={1.8} /></div>
                </div>
                <strong className="admin-metric-value">{values[metric.key as keyof typeof values]}</strong>
                <span className="admin-metric-note">{metric.note}</span>
              </motion.article>
            );
          })}
        </motion.section>
      )}

      <motion.section
        className="admin-panel admin-sales-panel"
        initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={shouldReduceMotion ? { duration: 0 } : { delay: 0.12, duration: 0.38, ease: "easeOut" }}
      >
        <div className="admin-panel-heading admin-sales-heading">
          <div>
            <span className="admin-eyebrow">RECENT PERFORMANCE</span>
            <h3>Order activity</h3>
            <p>Daily order volume across the latest available seven days.</p>
          </div>
          <div className="admin-sales-summary"><strong>{chartTotal.toLocaleString()}</strong><span>orders · 7 days</span></div>
        </div>
        {busy ? (
          <AdminLoading label="Preparing order activity…" />
        ) : chartDays.length === 0 ? (
          <div className="admin-sales-empty">No order activity is available for this period yet.</div>
        ) : (
          <div className="admin-sales-chart" role="img" aria-label={"Daily orders over the latest " + chartDays.length + " days"}>
            {chartDays.map((day, index) => {
              const barHeight = day.orders === 0 ? 4 : Math.max(10, (day.orders / chartMaximum) * 100);
              const dayLabel = new Intl.DateTimeFormat("en-BD", { weekday: "short" }).format(new Date(day.date + "T00:00:00"));
              return (
                <div className="admin-sales-day" key={day.date}>
                  <span className="admin-sales-count">{day.orders}</span>
                  <div className="admin-sales-track">
                    <motion.div
                      className="admin-sales-bar"
                      initial={shouldReduceMotion ? false : { scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={shouldReduceMotion ? { duration: 0 } : { delay: 0.2 + index * 0.055, duration: 0.42, ease: "easeOut" }}
                      style={{ height: barHeight + "%" }}
                    />
                  </div>
                  <span className="admin-sales-day-label">{dayLabel}</span>
                </div>
              );
            })}
          </div>
        )}
      </motion.section>

      <motion.div className="admin-dashboard-grid" variants={stagger} initial={shouldReduceMotion ? false : "hidden"} animate="visible">
        <motion.section className="admin-panel" variants={reveal}>
          <div className="admin-panel-heading">
            <div><span className="admin-eyebrow">STORE ACTIVITY</span><h3>Recent orders</h3></div>
            <Link href="/admin/orders">View all <ArrowUpRight size={15} /></Link>
          </div>
          {busy ? (
            <AdminLoading />
          ) : orders.length === 0 ? (
            <div className="admin-table-empty">No orders have been recorded yet.</div>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead><tr><th>ORDER</th><th>CUSTOMER</th><th>TOTAL</th><th>STATUS</th></tr></thead>
                <tbody>{orders.map((order) => (
                  <tr key={order.id}>
                    <td><strong>{order.orderNumber}</strong><small>{formatDate(order.createdAt)}</small></td>
                    <td>{order.customerName}</td>
                    <td>{formatMoney(order.totalPaisa)}</td>
                    <td><AdminStatus value={order.status} /></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </motion.section>

        <motion.section className="admin-panel" variants={reveal}>
          <div className="admin-panel-heading">
            <div><span className="admin-eyebrow">QUICK ACCESS</span><h3>Management workspace</h3></div>
          </div>
          <div className="admin-setup-list">
            {setup.map((item) => {
              const Icon = item.icon;
              return (
                <Link href={item.href} key={item.href} className="admin-setup-item">
                  <div className="admin-setup-icon"><Icon size={17} strokeWidth={1.8} /></div>
                  <div><strong>{item.title}</strong><small>{item.description}</small></div>
                  <ArrowUpRight size={14} />
                </Link>
              );
            })}
          </div>
        </motion.section>
      </motion.div>

      <motion.div
        className="admin-preview-notice"
        initial={shouldReduceMotion ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={shouldReduceMotion ? { duration: 0 } : { delay: 0.25, duration: 0.35 }}
      >
        <strong>Reporting note</strong>
        <p>Revenue shows paid payment records only. Orders awaiting COD collection are not included as collected revenue. Dashboard analytics cover the most recent 30 calendar days.</p>
      </motion.div>
    </div>
  );
}
