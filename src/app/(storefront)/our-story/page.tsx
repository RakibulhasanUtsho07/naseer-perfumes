import type { Metadata } from "next";
import Link from "next/link";
import EditorialPage from "@/components/ui/EditorialPage";

export const metadata: Metadata = {
  title: "Our Story",
  description: "The story and point of view behind Naseer Perfumes.",
};

export default function OurStoryPage() {
  return (
    <EditorialPage
      eyebrow="A PERSONAL FRAGRANCE"
      title={<>A scent.<br /><em>Your story.</em></>}
      description="Naseer Perfumes is a fragrance world shaped around personal expression. The details of our beginning are being prepared for the next chapter."
    >
      <p><span className="editorial-page__placeholder">[FILL: FOUNDER NARRATIVE]</span></p>
      <p>The founder’s story, inspiration, ingredient philosophy and craftsmanship notes will be added here once the brand’s approved copy is ready. We will not publish unverified sourcing or manufacturing claims.</p>
      <div className="editorial-page__actions">
        <Link href="/collection" className="gold-button">EXPLORE THE COLLECTION</Link>
        <Link href="/contact" className="outline-button">GET IN TOUCH</Link>
      </div>
    </EditorialPage>
  );
}
