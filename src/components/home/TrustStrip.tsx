const highlights = [
  {
    number: "03",
    label: "Fragrance directions",
    detail: "Warm & Amber · Fresh & Aquatic · Floral & Woody",
  },
  {
    number: "04",
    label: "Product perspectives",
    detail: "Front · 45° · Side · Rear",
  },
  {
    number: "04",
    label: "Guided discovery steps",
    detail: "Occasion · Season · Mood · Intensity",
  },
  {
    number: "3D",
    label: "Interactive product view",
    detail: "Explore the product gallery experience",
  },
];

export default function TrustStrip() {
  return (
    <section className="naseer-trust-strip" aria-label="Ways to explore Naseer">
      <div className="container-shell naseer-trust-strip__grid">
        {highlights.map((item) => (
          <div className="naseer-trust-strip__item" key={item.label}>
            <span className="naseer-trust-strip__number">{item.number}</span>
            <div className="naseer-trust-strip__copy">
              <strong>{item.label}</strong>
              <span>{item.detail}</span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
