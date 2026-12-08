import { products, type FragranceMood, type ProductConcept } from "@/data/products";

export type ScentQuizAnswers = {
  occasion: string;
  season: string;
  mood: FragranceMood;
  intensity: "soft" | "balanced" | "bold";
};

export type ScoredFragrance = {
  product: ProductConcept;
  score: number;
  matchedFactors: string[];
};

const intensityTarget: Record<ScentQuizAnswers["intensity"], number> = {
  soft: 1.5,
  balanced: 3,
  bold: 4.5,
};

function matchesConfirmedValue(values: string[], answer: string) {
  if (!answer) return false;
  const normalizedAnswer = answer.trim().toLocaleLowerCase();
  return values.some((value) =>
    value !== "[FILL]" && value.trim().toLocaleLowerCase().includes(normalizedAnswer),
  );
}

/** Values, when supplied, use a 0–5 scale. Null and [FILL] values are skipped. */
export function scoreScentChoices(
  answers: ScentQuizAnswers,
  catalogue: ProductConcept[] = products,
): ScoredFragrance[] {
  return catalogue
    .map((product, index) => {
      let score = 0;
      const matchedFactors: string[] = [];

      if (product.mood === answers.mood) {
        score += 3;
        matchedFactors.push("mood");
      }
      if (matchesConfirmedValue(product.season, answers.season)) {
        score += 2;
        matchedFactors.push("season");
      }
      if (matchesConfirmedValue(product.occasion, answers.occasion)) {
        score += 2;
        matchedFactors.push("occasion");
      }

      const wearValues = [product.longevity.value, product.projection.value]
        .filter((value): value is number => value !== null && Number.isFinite(value))
        .map((value) => Math.max(0, Math.min(5, value)));

      if (wearValues.length > 0) {
        const averageWear = wearValues.reduce((total, value) => total + value, 0) / wearValues.length;
        const distance = Math.abs(averageWear - intensityTarget[answers.intensity]);
        if (distance <= 1) {
          score += 2;
          matchedFactors.push("intensity");
        } else if (distance <= 2) {
          score += 1;
        }
      }

      return { product, score, matchedFactors, originalIndex: index };
    })
    .sort((a, b) => b.score - a.score || a.originalIndex - b.originalIndex)
    .map(({ product, score, matchedFactors }) => ({ product, score, matchedFactors }));
}

export function recommendScent(
  answers: ScentQuizAnswers,
  catalogue: ProductConcept[] = products,
): { primary: ScoredFragrance | null; alternate: ScoredFragrance | null } {
  const ranked = scoreScentChoices(answers, catalogue);
  return { primary: ranked[0] ?? null, alternate: ranked[1] ?? null };
}
