import type { Metadata } from "next";
import Link from "next/link";
import EditorialPage from "@/components/ui/EditorialPage";

export const metadata: Metadata = {
  title: "Stores",
  description: "Store and stockist information for Naseer Perfumes.",
  alternates: { canonical: "/stores" },
  robots: { index: false, follow: false },
};

export default function StoresPage() {
  return (
    <EditorialPage
      eyebrow="VISIT NASEER"
      title={<>A closer<br /><em>experience.</em></>}
      description="Store and stockist information will be shared here when confirmed."
    >
      <p><span className="editorial-page__placeholder">[FILL: CONFIRMED STORE ADDRESS AND OPENING HOURS]</span></p>
      <p>No physical store locations or stockists are listed yet. We will only add verified addresses, hours and availability.</p>
      <div className="editorial-page__actions">
        <Link href="/contact" className="gold-button">CONTACT NASEER</Link>
        <Link href="/collection" className="outline-button">EXPLORE FRAGRANCES</Link>
      </div>
    </EditorialPage>
  );
}
