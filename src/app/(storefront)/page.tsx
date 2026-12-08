import HeroSection from "@/components/home/HeroSection";
import TrustStrip from "@/components/home/TrustStrip";
import FeaturedProducts from "@/components/home/FeaturedProducts";
import DiscoveryGiftSection from "@/components/home/DiscoveryGiftSection";
import BrandStory from "@/components/home/BrandStory";
import SignatureCTA from "@/components/home/SignatureCTA";
import ReviewsSection from "@/components/home/ReviewsSection";
import SocialHubSection from "@/components/home/SocialHubSection";

export default function Home() {
  return (
    <main id="top">
      <HeroSection />
      <TrustStrip />
      <FeaturedProducts />
      <DiscoveryGiftSection />
      <BrandStory />
      <SignatureCTA />
      <ReviewsSection />
      <SocialHubSection />
    </main>
  );
}
