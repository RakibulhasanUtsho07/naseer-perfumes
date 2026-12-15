import "./admin-ui.css";

import { Suspense } from "react";
import { AdminAuthProvider } from "@/components/admin/AdminAuthProvider";
import AdminShell from "@/components/admin/AdminShell";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminAuthProvider>
      <Suspense fallback={<div className="admin-auth-loading"><span className="admin-spin" /><p>Loading admin workspace…</p></div>}>
        <AdminShell>{children}</AdminShell>
      </Suspense>
    </AdminAuthProvider>
  );
}
