import type { Metadata } from "next";
import EditorialPage from "@/components/ui/EditorialPage";

export const metadata: Metadata = {
  title: "Contact",
  description: "Contact information for Naseer Perfumes.",
  alternates: { canonical: "/contact" },
  robots: { index: false, follow: false },
};

export default function ContactPage() {
  return (
    <EditorialPage
      eyebrow="WE WOULD LOVE TO HEAR FROM YOU"
      title={<>Start a<br /><em>conversation.</em></>}
      description="For questions about the collections, product details or future availability, our contact channel will be published here."
    >
      <p><span className="editorial-page__placeholder">[FILL: OFFICIAL EMAIL ADDRESS]</span></p>
      <p><span className="editorial-page__placeholder">[FILL: OFFICIAL PHONE / WHATSAPP, IF AVAILABLE]</span></p>
      <p>We have not added a contact form endpoint or social inbox until the official channel is confirmed.</p>
    </EditorialPage>
  );
}
