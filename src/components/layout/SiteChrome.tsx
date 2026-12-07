
"use client";

import { Suspense, type ReactNode } from "react";
import { usePathname } from "next/navigation";

import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";

function SiteChromeContent({
  children,
}: {
  children: ReactNode;
}) {
  const pathname = usePathname();

  const isAdminRoute =
    pathname === "/admin" ||
    pathname.startsWith("/admin/");

  if (isAdminRoute) {
    return <>{children}</>;
  }

  return (
    <>
      <Navbar />
      {children}
      <Footer />
    </>
  );
}

export default function SiteChrome({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <Suspense fallback={<>{children}</>}>
      <SiteChromeContent>
        {children}
      </SiteChromeContent>
    </Suspense>
  );
}
