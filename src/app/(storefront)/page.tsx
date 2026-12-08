import HeroSection from "@/components/home/HeroSection";
import FeaturedProducts from "@/components/home/FeaturedProducts";
import BrandStory from "@/components/home/BrandStory";
import SignatureCTA from "@/components/home/SignatureCTA";

export default function Home() {
  return (
    <main id="top">
      <HeroSection />
      <FeaturedProducts />
      <BrandStory />
      <SignatureCTA />
    </main>
  );
}
