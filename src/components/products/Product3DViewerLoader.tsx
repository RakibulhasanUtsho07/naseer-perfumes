
"use client";

import dynamic from "next/dynamic";

const Product3DViewer = dynamic(
  () => import("@/components/3d/Product3DViewer"),
  {
    ssr: false,
    loading: () => (
      <div className="product-3d-fallback">
        Preparing your 3D experience...
      </div>
    ),
  }
);

export default function Product3DViewerLoader() {
  return <Product3DViewer />;
}
