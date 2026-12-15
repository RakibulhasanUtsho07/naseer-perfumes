"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { animate as animateValue, motion, useMotionValue, useReducedMotion, useSpring, useTransform, type Variants } from "framer-motion";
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
type CountList = { pagination: { total: number } };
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
  visible: { transition: { staggerChildren: 0.12, delayChildren: 0.08 } },
};
const reveal: Variants = {
  hidden: { opacity: 0, y: 28, scale: 0.985 },
  visible: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.52, ease: "easeOut" } },
};

function AnimatedMetric({ value, format, reducedMotion }: { value: number; format: (value: number) => string; reducedMotion: boolean }) {
  const count = useMotionValue(0);
  const spring = useSpring(count, { stiffness: 82, damping: 22, mass: 0.7 });
  const display = useTransform(spring, (latest) => format(latest));

  useEffect(() => {
    if (reducedMotion) {
      count.set(value);
      return;
    }
    const controls = animateValue(count, value, {
      duration: 1.45,
      ease: [0.16, 1, 0.3, 1],
    });
    return () => controls.stop();
  }, [count, value, reducedMotion]);

  return <motion.span aria-label={format(value)}>{display}</motion.span>;
}

function formatCount(value: number) {
  return Math.round(value).toLocaleString("en-BD");
}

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

  const metricNumbers = {
    revenue: overview ? overview.summary.collectedRevenuePaisa / 100 : 0,
    orders: overview?.summary.orderCount ?? 0,
    products,
    customers,
  };
  const chartDays = overview?.ordersByDay.slice(-7) ?? [];
  const chartMaximum = Math.max(1, ...chartDays.map((day) => day.orders));
  const chartTotal = chartDays.reduce((total, day) => total + day.orders, 0);

  return (
    <div className="admin-page admin-dashboard">
      <motion.div
        className="admin-dashboard-intro"
        initial={shouldReduceMotion ? false : { opacity: 0, y: 22, filter: "blur(7px)" }}
        animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
        transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.68, ease: "easeOut" }}
      >
        <motion.span className="admin-hero-orbit admin-hero-orbit--outer" aria-hidden="true"
          animate={shouldReduceMotion ? undefined : { rotate: 360 }}
          transition={{ duration: 42, repeat: Infinity, ease: "linear" }} />
        <motion.span className="admin-hero-orbit admin-hero-orbit--inner" aria-hidden="true"
          animate={shouldReduceMotion ? undefined : { rotate: -360 }}
          transition={{ duration: 29, repeat: Infinity, ease: "linear" }} />
        <motion.span className="admin-hero-orbit-dot" aria-hidden="true"
          animate={shouldReduceMotion ? undefined : { y: [0, -9, 0], opacity: [0.55, 1, 0.55] }}
          transition={{ duration: 3.6, repeat: Infinity, ease: "easeInOut" }} />
        <AdminPageIntro
          eyebrow="STORE OVERVIEW"
          title="Your store, in focus."
          description="A clear view of your Naseer Perfumes operations, from orders and revenue to the work that keeps your store moving."
          action={<motion.button className="admin-action-button admin-refresh-button" onClick={() => void load()} disabled={busy} whileHover={shouldReduceMotion ? undefined : { y: -2 }} whileTap={shouldReduceMotion ? undefined : { scale: 0.96 }}><RefreshCw size={14} className={busy ? "admin-refresh-icon" : ""} />{busy ? "Refreshing" : "Refresh data"}</motion.button>}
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
          whileInView="visible"
          viewport={{ once: true, amount: 0.12 }}
          aria-label="Store performance metrics"
        >
          {cards.map((metric) => {
            const Icon = metric.icon;
            return (
              <motion.article
                key={metric.key}
                className={"admin-metric-card admin-metric-card--live admin-metric-card--" + metric.accent}
                variants={reveal}
                whileHover={shouldReduceMotion ? undefined : { y: -7, scale: 1.018, transition: { type: "spring", stiffness: 320, damping: 22 } }}
                whileTap={shouldReduceMotion ? undefined : { scale: 0.985 }}
              >
                <div className="admin-metric-top">
                  <span>{metric.label}</span>
                  <motion.div className="admin-metric-icon" whileHover={shouldReduceMotion ? undefined : { rotate: [0, -8, 8, 0], scale: 1.08 }}>
                    <Icon size={18} strokeWidth={1.8} />
                  </motion.div>
                </div>
                <strong className="admin-metric-value">
                  <AnimatedMetric
                    value={metricNumbers[metric.key as keyof typeof metricNumbers]}
                    reducedMotion={shouldReduceMotion}
                    format={metric.key === "revenue" ? (value) => formatMoney(Math.round(value * 100)) : formatCount}
                  />
                </strong>
                <span className="admin-metric-note">{metric.note}</span>
                <motion.span className="admin-metric-sheen" aria-hidden="true"
                  initial={{ x: "-140%", opacity: 0 }}
                  whileHover={shouldReduceMotion ? undefined : { x: "140%", opacity: [0, 0.65, 0] }}
                  transition={{ duration: 0.7, ease: "easeInOut" }} />
              </motion.article>
            );
          })}
        </motion.section>
      )}

      <motion.section
        className="admin-panel admin-sales-panel"
        variants={reveal}
        initial={shouldReduceMotion ? false : "hidden"}
        whileInView="visible"
        viewport={{ once: true, amount: 0.18 }}
      >
        <div className="admin-panel-heading admin-sales-heading">
          <div>
            <span className="admin-eyebrow">RECENT PERFORMANCE</span>
            <h3>Order activity</h3>
            <p>Daily order volume across the latest available seven days.</p>
          </div>
          <motion.div className="admin-sales-summary" whileHover={shouldReduceMotion ? undefined : { y: -3, scale: 1.035 }} transition={{ type: "spring", stiffness: 300, damping: 20 }}>
            <strong>{chartTotal.toLocaleString()}</strong><span>orders · 7 days</span>
          </motion.div>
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
                      whileInView={{ scaleY: 1 }}
                      viewport={{ once: true, amount: 0.3 }}
                      transition={shouldReduceMotion ? { duration: 0 } : { delay: 0.18 + index * 0.09, duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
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

      <motion.div className="admin-dashboard-grid" variants={stagger} initial={shouldReduceMotion ? false : "hidden"} whileInView="visible" viewport={{ once: true, amount: 0.12 }}>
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
                <tbody>{orders.map((order, index) => (
                  <motion.tr
                    key={order.id}
                    initial={shouldReduceMotion ? false : { opacity: 0, x: -12 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true, amount: 0.25 }}
                    transition={shouldReduceMotion ? { duration: 0 } : { delay: index * 0.07, duration: 0.38, ease: "easeOut" }}
                    whileHover={shouldReduceMotion ? undefined : { backgroundColor: "rgba(198, 167, 103, 0.075)" }}
                  >
                    <td><strong>{order.orderNumber}</strong><small>{formatDate(order.createdAt)}</small></td>
                    <td>{order.customerName}</td>
                    <td>{formatMoney(order.totalPaisa)}</td>
                    <td><AdminStatus value={order.status} /></td>
                  </motion.tr>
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
            {setup.map((item, index) => {
              const Icon = item.icon;
              return (
                <motion.div key={item.href} initial={shouldReduceMotion ? false : { opacity: 0, x: 14 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, amount: 0.2 }} transition={shouldReduceMotion ? { duration: 0 } : { delay: index * 0.055, duration: 0.34, ease: "easeOut" }}>
                  <Link href={item.href} className="admin-setup-item">
                    <div className="admin-setup-icon"><Icon size={17} strokeWidth={1.8} /></div>
                    <div><strong>{item.title}</strong><small>{item.description}</small></div>
                    <motion.span aria-hidden="true" whileHover={shouldReduceMotion ? undefined : { x: 4, y: -3 }}><ArrowUpRight size={14} /></motion.span>
                  </Link>
                </motion.div>
              );
            })}
          </div>
        </motion.section>
      </motion.div>

      <motion.div
        className="admin-preview-notice"
        variants={reveal}
        initial={shouldReduceMotion ? false : "hidden"}
        whileInView="visible"
        viewport={{ once: true, amount: 0.25 }}
      >
        <strong>Reporting note</strong>
        <p>Revenue shows paid payment records only. Orders awaiting COD collection are not included as collected revenue. Dashboard analytics cover the most recent 30 calendar days.</p>
      </motion.div>
    </div>
  );
}
