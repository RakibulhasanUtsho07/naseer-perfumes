"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion, useScroll, useSpring } from "framer-motion";
import {
  ArrowUpRight, BarChart3, ClipboardList, FileText, LayoutDashboard,
  LogOut, Menu, Package, Percent, Settings, ShieldCheck, ShoppingBag, Star, Users,
  Warehouse, X,
} from "lucide-react";
import { useAdminAuth } from "@/components/admin/AdminAuthProvider";

const navigation = [
  { label: "Dashboard", href: "/admin", icon: LayoutDashboard },
  { label: "Products", href: "/admin/products", icon: Package },
  { label: "Orders", href: "/admin/orders", icon: ClipboardList },
  { label: "Inventory", href: "/admin/inventory", icon: Warehouse },
  { label: "Customers", href: "/admin/customers", icon: Users },
  { label: "Coupons", href: "/admin/coupons", icon: Percent },
  { label: "Reviews", href: "/admin/reviews", icon: Star },
  { label: "Content", href: "/admin/content", icon: FileText },
  { label: "Analytics", href: "/admin/analytics", icon: BarChart3 },
  { label: "Team", href: "/admin/team", icon: ShieldCheck },
  { label: "Settings", href: "/admin/settings", icon: Settings },
];

const titles: Record<string, string> = Object.fromEntries(navigation.map((item) => [item.href, item.label]));
titles["/admin/products/new"] = "Add Product";
titles["/admin/login"] = "Admin Sign In";
titles["/admin/invite"] = "Accept Manager Invitation";

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const shouldReduceMotion = Boolean(useReducedMotion());
  const { scrollYProgress } = useScroll();
  const scrollProgress = useSpring(scrollYProgress, { stiffness: 110, damping: 30, restDelta: 0.001 });
  const { admin, status, apiConfigured, signOut } = useAdminAuth();
  const isLogin = pathname === "/admin/login";
  const isPublicAuthPage = isLogin || pathname === "/admin/invite";
  const visibleNavigation = navigation.filter((item) =>
    (item.href !== "/admin/team" && item.href !== "/admin/settings") || admin?.role === "owner"
  );
  const pageTitle = titles[pathname] ?? (pathname.startsWith("/admin/products/") ? "Product Details" : "Admin Workspace");

  useEffect(() => {
    if (!isPublicAuthPage && status === "unauthenticated") router.replace("/admin/login");
    if (isLogin && status === "authenticated") router.replace("/admin");
  }, [isLogin, isPublicAuthPage, status, router]);

  async function logout() {
    await signOut();
    router.replace("/admin/login");
  }

  if (isPublicAuthPage) return <>{children}</>;
  if (status === "loading" || status === "unauthenticated") {
    return <div className="admin-auth-loading"><span className="admin-spin" /><p>Verifying secure admin session…</p></div>;
  }

  function closeMenu() { setMenuOpen(false); }

  return <div className="admin-shell">
    <AnimatePresence>
      {menuOpen && (
        <motion.button
          type="button"
          className="admin-sidebar-overlay"
          aria-label="Close admin navigation"
          onClick={closeMenu}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.2 }}
        />
      )}
    </AnimatePresence>

    <aside className={"admin-sidebar " + (menuOpen ? "admin-sidebar--open" : "")}>
      <div className="admin-brand">
        <Link href="/admin" onClick={closeMenu}>
          <span className="admin-brand-symbol">N.</span>
          <span className="admin-brand-name">NASEER<small>PERFUMES ADMIN</small></span>
        </Link>
        <button type="button" className="admin-mobile-close" onClick={closeMenu} aria-label="Close sidebar"><X size={20} /></button>
      </div>

      <div className="admin-nav-label">WORKSPACE</div>
      <nav className="admin-nav" aria-label="Admin workspace">
        {visibleNavigation.map((item, index) => {
          const Icon = item.icon;
          const active = pathname === item.href || (item.href !== "/admin" && pathname.startsWith(item.href + "/"));
          return <Link
            key={item.href}
            href={item.href}
            onClick={closeMenu}
            className={"admin-nav-link " + (active ? "admin-nav-link--active" : "")}
            aria-current={active ? "page" : undefined}
            style={{ animationDelay: shouldReduceMotion ? "0ms" : (index * 24) + "ms" }}
          >
            <Icon size={18} strokeWidth={1.8} />
            <span>{item.label}</span>
            {active && <motion.span layoutId="admin-active-nav-indicator" className="admin-nav-indicator" transition={shouldReduceMotion ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 34 }} />}
          </Link>;
        })}
      </nav>

      <div className="admin-sidebar-bottom">
        <div className="admin-sidebar-label">STORE</div>
        <Link href="/" className="admin-store-link" onClick={closeMenu}>
          <ShoppingBag size={17} /><span>View Storefront</span><ArrowUpRight size={14} />
        </Link>
        <div className="admin-profile">
          <div className="admin-profile-avatar">{admin?.role === "owner" ? "OW" : "MG"}</div>
          <div><strong>{admin?.username ?? "Admin"}</strong><small>{admin?.role ?? "staff"}</small></div>
          <ShieldCheck size={16} />
        </div>
      </div>
    </aside>

    <div className="admin-main">
      <header className="admin-topbar">
        <motion.div className="admin-scroll-progress" style={{ scaleX: scrollProgress }} aria-hidden="true" />
        <div className="admin-topbar-left">
          <motion.button type="button" className="admin-mobile-toggle" onClick={() => setMenuOpen(true)} aria-label="Open admin navigation" whileTap={shouldReduceMotion ? undefined : { scale: 0.9 }}>
            <Menu size={22} />
          </motion.button>
          <div>
            <div className="admin-breadcrumb">NASEER PERFUMES <span>/</span> ADMIN</div>
            <h1>{pageTitle}</h1>
          </div>
        </div>
        <div className="admin-topbar-actions">
          <span className="admin-preview-badge admin-live-badge"><span />{apiConfigured ? "LIVE API" : "API NOT SET"}</span>
          <motion.button type="button" className="admin-logout-button" onClick={logout} whileTap={shouldReduceMotion ? undefined : { scale: 0.96 }}>
            <LogOut size={15} /> Sign out
          </motion.button>
          <Link href="/" className="admin-view-store">View Store <ArrowUpRight size={15} /></Link>
        </div>
      </header>

      <main className="admin-content">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={pathname}
            className="admin-route-transition"
            initial={shouldReduceMotion ? false : { opacity: 0, y: 18, filter: "blur(5px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={shouldReduceMotion ? undefined : { opacity: 0, y: -8, filter: "blur(3px)" }}
            transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.32, ease: "easeOut" }}
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="admin-footer">
        <span>© 2026 NASEER PERFUMES</span>
        <span>SECURE ADMIN WORKSPACE · {admin?.role?.toUpperCase()}</span>
      </footer>
    </div>
  </div>;
}
