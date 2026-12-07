
"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  ArrowUpRight,
  Boxes,
  ClipboardList,
  LayoutDashboard,
  Menu,
  Package,
  ShoppingBag,
  Users,
  Warehouse,
  X,
} from "lucide-react";

const navigation = [
  {
    label: "Dashboard",
    href: "/admin",
    icon: LayoutDashboard,
  },
  {
    label: "Products",
    href: "/admin/products",
    icon: Package,
  },
  {
    label: "Orders",
    href: "/admin/orders",
    icon: ClipboardList,
  },
  {
    label: "Inventory",
    href: "/admin/inventory",
    icon: Warehouse,
  },
  {
    label: "Customers",
    href: "/admin/customers",
    icon: Users,
  },
];

const titles: Record<string, string> = {
  "/admin": "Dashboard",
  "/admin/products": "Products",
  "/admin/products/new": "Add Product",
  "/admin/orders": "Orders",
  "/admin/inventory": "Inventory",
  "/admin/customers": "Customers",
};

export default function AdminShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  const [menuOpen, setMenuOpen] = useState(false);

  const pageTitle =
    titles[pathname] ??
    (pathname.startsWith("/admin/products/")
      ? "Product Details"
      : "Admin Workspace");

  function closeMenu() {
    setMenuOpen(false);
  }

  return (
    <div className="admin-shell">

      {/* Mobile overlay */}
      {menuOpen && (
        <button
          type="button"
          className="admin-sidebar-overlay"
          aria-label="Close admin navigation"
          onClick={closeMenu}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`admin-sidebar ${
          menuOpen ? "admin-sidebar--open" : ""
        }`}
      >
        <div className="admin-brand">
          <Link href="/admin" onClick={closeMenu}>
            <span className="admin-brand-symbol">N.</span>

            <span className="admin-brand-name">
              NASEER
              <small>PERFUMES ADMIN</small>
            </span>
          </Link>

          <button
            type="button"
            className="admin-mobile-close"
            onClick={closeMenu}
            aria-label="Close sidebar"
          >
            <X size={20} />
          </button>
        </div>

        <div className="admin-nav-label">
          WORKSPACE
        </div>

        <nav className="admin-nav">
          {navigation.map((item) => {
            const Icon = item.icon;

            const active =
              pathname === item.href ||
              (item.href !== "/admin" &&
                pathname.startsWith(`${item.href}/`));

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={closeMenu}
                className={`admin-nav-link ${
                  active ? "admin-nav-link--active" : ""
                }`}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={18} />

                <span>{item.label}</span>

                {active && (
                  <span className="admin-nav-indicator" />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="admin-sidebar-bottom">

          <div className="admin-sidebar-label">
            STORE
          </div>

          <Link
            href="/"
            className="admin-store-link"
            onClick={closeMenu}
          >
            <ShoppingBag size={17} />
            <span>View Storefront</span>
            <ArrowUpRight size={14} />
          </Link>

          <div className="admin-profile">
            <div className="admin-profile-avatar">
              NP
            </div>

            <div>
              <strong>Admin Preview</strong>
              <small>Setup workspace</small>
            </div>

            <Boxes size={16} />
          </div>

        </div>
      </aside>

      {/* Main Workspace */}
      <div className="admin-main">

        <header className="admin-topbar">

          <div className="admin-topbar-left">

            <button
              type="button"
              className="admin-mobile-toggle"
              onClick={() => setMenuOpen(true)}
              aria-label="Open admin navigation"
            >
              <Menu size={22} />
            </button>

            <div>
              <div className="admin-breadcrumb">
                NASEER PERFUMES / ADMIN
              </div>

              <h1>{pageTitle}</h1>
            </div>

          </div>

          <div className="admin-topbar-actions">
            <span className="admin-preview-badge">
              PREVIEW MODE
            </span>

            <Link
              href="/"
              className="admin-view-store"
            >
              View Store
              <ArrowUpRight size={15} />
            </Link>
          </div>

        </header>

        <main className="admin-content">
          {children}
        </main>

        <footer className="admin-footer">
          <span>
            © 2026 NASEER PERFUMES
          </span>

          <span>
            ADMIN WORKSPACE · FRONTEND PREVIEW
          </span>
        </footer>

      </div>
    </div>
  );
}
