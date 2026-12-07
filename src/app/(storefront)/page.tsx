import HeroSection from "@/components/home/HeroSection";
import FeaturedProducts from "@/components/home/FeaturedProducts";
import ScrollStorySection from "@/components/home/ScrollStorySection";
import BrandStory from "@/components/home/BrandStory";

export default function Home() {
  return (
    <main>
      <HeroSection />
      <FeaturedProducts />
      <ScrollStorySection />
      <BrandStory />
    </main>
  );
}