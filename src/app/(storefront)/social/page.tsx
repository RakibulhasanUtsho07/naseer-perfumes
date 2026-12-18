import type { Metadata } from "next";
import SocialHubSection from "@/components/home/SocialHubSection";

export const metadata: Metadata = {
  title: "Social Hub",
  description: "A visual journal from the world of Naseer Perfumes.",
};

export default function SocialHubPage() {
  return (
    <main className="social-hub-page">
      <div className="social-hub-page__intro">
        <span className="naseer-cinema-kicker"><span aria-hidden="true" />THE NASEER WORLD</span>
        <h1>A visual note<br /><em>from our world.</em></h1>
        <p>A considered collection of moments, imagery and fragrance stories. Official posts will be added from the brand’s approved social channels.</p>
      </div>
      <SocialHubSection />
    </main>
  );
}
