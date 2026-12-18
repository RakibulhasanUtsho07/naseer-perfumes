import type { Metadata } from "next";

import HeroSection from "@/components/home/HeroSection";
import FragranceEditSection from "@/components/home/FragranceEditSection";
import FeaturedProducts from "@/components/home/FeaturedProducts";
import InteractiveScentFinderSection from "@/components/home/InteractiveScentFinderSection";
import ExperienceSection from "@/components/home/ExperienceSection";
import DiscoveryGiftSection from "@/components/home/DiscoveryGiftSection";
import BrandStory from "@/components/home/BrandStory";
import SignatureCTA from "@/components/home/SignatureCTA";
import ReviewsSection from "@/components/home/ReviewsSection";
import SocialHubSection from "@/components/home/SocialHubSection";

export const metadata: Metadata = {
  title: { absolute: "Naseer Perfumes | A Personal Fragrance" },
  description: "Three fragrance directions from Naseer Perfumes. Discover Warm & Amber, Fresh & Aquatic, and Floral & Woody.",
  alternates: { canonical: "/" },
};

export default function Home() {
  return (
    <main id="top">
      <HeroSection />
      <FeaturedProducts />
      <InteractiveScentFinderSection />
      <FragranceEditSection />
      <ExperienceSection />
      <DiscoveryGiftSection />
      <BrandStory />
      <SignatureCTA />
      <ReviewsSection />
      <SocialHubSection />
    </main>
  );
}
