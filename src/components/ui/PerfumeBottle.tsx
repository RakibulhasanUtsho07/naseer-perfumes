
type PerfumeBottleProps = {
  variant?: "gold" | "ice" | "rose";
  size?: "hero" | "card";
};

export default function PerfumeBottle({
  variant = "gold",
  size = "hero",
}: PerfumeBottleProps) {
  const variantClass =
    variant === "gold"
      ? ""
      : `bottle-scene--${variant}`;

  return (
    <div
      className={`bottle-scene ${variantClass} ${
        size === "card" ? "bottle-scene--card" : ""
      }`}
      role="img"
      aria-label="Naseer Perfumes decorative bottle concept"
    >
      <div className="bottle-cap" />
      <div className="bottle-neck" />

      <div className="bottle-body">
        <div className="bottle-liquid" />

        <div className="bottle-label">
          <strong>NASEER</strong>
          <span>PERFUMES</span>
        </div>
      </div>
    </div>
  );
}
