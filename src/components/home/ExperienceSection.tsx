import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

const journeys = [
  {
    number: "01",
    eyebrow: "THREE SCENT WORLDS",
    title: "Explore by mood",
    description: "Move between Warm & Amber, Fresh & Aquatic, and Floral & Woody.",
    href: "#collection",
    action: "EXPLORE COLLECTION",
  },
  {
    number: "02",
    eyebrow: "A GUIDED DISCOVERY",
    title: "Find your scent",
    description: "A four-step guide shaped around occasion, season, mood and intensity.",
    href: "/find-your-scent",
    action: "START THE FINDER",
  },
  {
    number: "03",
    eyebrow: "A CLOSER LOOK",
    title: "Explore the details",
    description: "Browse product perspectives and open the interactive 3D viewer on product pages.",
    href: "/collection",
    action: "VIEW PRODUCTS",
  },
  {
    number: "04",
    eyebrow: "PERSONAL ENQUIRIES",
    title: "Ask before you choose",
    description: "Contact Naseer about current product details, collection availability and gifting plans.",
    href: "/contact",
    action: "CONTACT NASEER",
  },
];

export default function ExperienceSection() {
  return (
    <section className="naseer-experiences" aria-labelledby="naseer-experiences-title">
      <div className="container-shell">
        <div className="naseer-experiences__heading">
          <div>
            <span className="naseer-editorial-kicker"><span aria-hidden="true" />DISCOVER YOUR WAY</span>
            <h2 id="naseer-experiences-title">A more personal<br /><em>way to explore.</em></h2>
          </div>
          <p>Start with a fragrance family, follow a guided scent finder, or take a closer look at the collection.</p>
        </div>

        <div className="naseer-experiences__grid">
          {journeys.map((journey) => (
            <Link className="naseer-experiences__card" href={journey.href} key={journey.number}>
              <span className="naseer-experiences__number">{journey.number}</span>
              <span className="naseer-experiences__eyebrow">{journey.eyebrow}</span>
              <h3>{journey.title}</h3>
              <p>{journey.description}</p>
              <span className="naseer-experiences__action">
                {journey.action} <ArrowUpRight size={15} />
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
